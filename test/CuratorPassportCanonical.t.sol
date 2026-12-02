// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Deployers} from "@uniswap/v4-core/test/utils/Deployers.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {Vm} from "../lib/v4-periphery/lib/v4-core/lib/forge-std/src/Vm.sol";
import {IERC20} from "forge-std/interfaces/IERC20.sol";
import {IERC721} from "forge-std/interfaces/IERC721.sol";
import {SlippageCheck} from "v4-periphery/src/libraries/SlippageCheck.sol";
import {ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {IMsgSender} from "v4-periphery/src/interfaces/IMsgSender.sol";
import {IPositionManager} from "v4-periphery/src/interfaces/IPositionManager.sol";
import {LiquidityOperations} from "v4-periphery/test/shared/LiquidityOperations.sol";
import {PositionConfig} from "v4-periphery/test/shared/PositionConfig.sol";
import {HookMiner} from "v4-periphery/test/shared/HookMiner.sol";
import {DeployPermit2} from "permit2/test/utils/DeployPermit2.sol";
import {IAllowanceTransfer} from "permit2/src/interfaces/IAllowanceTransfer.sol";
import {CuratorPassport} from "../src/CuratorPassport.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {CustomRevert} from "@uniswap/v4-core/src/libraries/CustomRevert.sol";
import {Planner, Plan} from "v4-periphery/test/shared/Planner.sol";
import {Actions} from "v4-periphery/src/libraries/Actions.sol";
import {ActivityPayload} from "./fixtures/ActivityPayload.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {PoolId} from "@uniswap/v4-core/src/types/PoolId.sol";
import {CuratorPassportHook} from "../src/CuratorPassportHook.sol";

/// @notice Canonical ERC20-only direct-wallet path. Permit2's official fixture
/// installs its real precompiled runtime; PositionManager and PoolManager are real.
contract CuratorPassportCanonicalTest is Deployers, LiquidityOperations {
    CuratorPassport internal passport;
    CuratorPassportHook internal passportHook;
    IAllowanceTransfer internal permit2;
    IERC721 internal posm;
    PositionConfig internal config;
    address internal alice;
    address internal bob;
    address internal bobIdentityWallet;
    address internal verifier;
    bytes32 internal curatorId;
    uint256 internal tokenId;
    uint256 internal constant LIQUIDITY = 1e18;
    bytes32 internal constant ACTIVITY_TOPIC = keccak256(
        "LiquidityActivity(bytes32,bytes32,uint256,address,uint8,int256,int24,int24,uint64,bytes32,int128,int128,int128,int128,uint8)"
    );

    function setUp() public {
        alice = makeAddr("Alice");
        bob = makeAddr("Bob management wallet");
        bobIdentityWallet = makeAddr("Bob identity wallet");
        verifier = makeAddr("verifier");
        deployFreshManagerAndRouters();
        (currency0, currency1) = deployMintAndApprove2Currencies();
        permit2 = IAllowanceTransfer((new DeployPermit2()).deployPermit2());
        // Descriptor and WETH are unused for this ERC20-only fixture. No NFT
        // metadata or native wrapping behavior is claimed by these tests.
        lpm = IPositionManager(
            deployCode(
                "PositionManager.sol:PositionManager",
                abi.encode(manager, permit2, uint256(100_000), address(0), address(0))
            )
        );
        posm = IERC721(address(lpm));
        // Exercise the deployable default artifacts, rather than the test
        // profile's copies of Passport and Hook.
        passport = CuratorPassport(deployCode("out/CuratorPassport.sol/CuratorPassport.json", abi.encode(verifier)));
        bytes memory args = abi.encode(manager, address(passport), address(lpm));
        bytes memory hookCode = vm.getCode("out/CuratorPassportHook.sol/CuratorPassportHook.json");
        (address predicted, bytes32 salt) = HookMiner.find(address(this), uint160(0x0F00), hookCode, args);
        bytes memory initcode = abi.encodePacked(hookCode, args);
        address deployed;
        assembly ("memory-safe") {
            deployed := create2(0, add(initcode, 32), mload(initcode), salt)
        }
        require(deployed != address(0), "Hook deployment failed");
        passportHook = CuratorPassportHook(deployed);
        assertEq(address(passportHook), predicted);
        assertEq(uint160(address(passportHook)) & uint160(0x3fff), uint160(0x0f00));
        PoolKey memory key = PoolKey(currency0, currency1, 3000, 60, IHooks(address(passportHook)));
        manager.initialize(key, uint160(1) << 96);
        config = PositionConfig(key, -120, 120);
        _fundAndApprove(alice);
        _fundAndApprove(bob);
        vm.prank(bobIdentityWallet);
        curatorId = passport.registerCurator();
        vm.prank(bobIdentityWallet);
        passport.authorizeWallet(bob);
        vm.prank(bob);
        passport.acceptWalletAuthorization(curatorId);
        vm.prank(verifier);
        passport.verifyCurator(curatorId);
        tokenId = lpm.nextTokenId();
        vm.prank(alice);
        mint(config, LIQUIDITY, alice, "");
        assertEq(posm.ownerOf(tokenId), alice);
        vm.prank(alice);
        passport.enrollPosition(address(lpm), tokenId, curatorId);
    }

    function test_CanonicalApprovedIncreaseAttributesExactContext() public {
        _approveBob();
        (uint256 before0, uint256 before1) = _balances(bob);
        vm.recordLogs();
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, "");
        ActivityPayload memory data = _assertClassified(vm.getRecordedLogs(), bob, int256(LIQUIDITY), 1, 0);
        _assertBalanceDeltas(data, bob, before0, before1);
        assertEq(data.feesAccrued0, 0);
        assertEq(data.feesAccrued1, 0);
        assertLt(data.amount0, 0);
        assertLt(data.amount1, 0);
        assertEq(lpm.getPositionLiquidity(tokenId), 2 * LIQUIDITY);
        assertEq(IMsgSender(address(lpm)).msgSender(), address(0), "execution context must clear");
    }

    function test_CanonicalApprovedDecreaseAttributesExactContext() public {
        _approveBob();
        (uint256 before0, uint256 before1) = _balances(bob);
        vm.recordLogs();
        vm.prank(bob);
        decreaseLiquidity(tokenId, config, LIQUIDITY / 2, "");
        ActivityPayload memory data = _assertClassified(vm.getRecordedLogs(), bob, -int256(LIQUIDITY / 2), 1, 0);
        _assertBalanceDeltas(data, bob, before0, before1);
        assertEq(data.feesAccrued0, 0);
        assertEq(data.feesAccrued1, 0);
        assertGt(data.amount0, 0);
        assertGt(data.amount1, 0);
        assertEq(lpm.getPositionLiquidity(tokenId), LIQUIDITY / 2);
    }

    function test_UnapprovedNFTOperatorRejectedDespiteEnrollmentAndMembership() public {
        vm.expectRevert(abi.encodeWithSelector(IPositionManager.NotApproved.selector, bob));
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, "");
        assertEq(lpm.getPositionLiquidity(tokenId), LIQUIDITY);
    }

    function test_ApprovedNoncuratorOperationIsUnattributable() public {
        address other = makeAddr("noncurator");
        _fundAndApprove(other);
        vm.prank(alice);
        posm.approve(other, tokenId);
        vm.recordLogs();
        vm.prank(other);
        increaseLiquidity(tokenId, config, LIQUIDITY, "");
        _assertClassified(vm.getRecordedLogs(), other, int256(LIQUIDITY), 0, 2);
        assertEq(lpm.getPositionLiquidity(tokenId), 2 * LIQUIDITY);
    }

    function test_RevokedCuratorStillNFTApprovedButNotAttributed() public {
        _approveBob();
        _revokeBob();
        vm.recordLogs();
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, "");
        _assertClassified(vm.getRecordedLogs(), bob, int256(LIQUIDITY), 0, 2);
        assertEq(lpm.getPositionLiquidity(tokenId), 2 * LIQUIDITY);
    }

    function test_LPFullExitAfterCuratorRevocationIsClassifiedAsLP() public {
        _approveBob();
        _revokeBob();
        uint256 before0 = IERC20(Currency.unwrap(currency0)).balanceOf(alice);
        uint256 before1 = IERC20(Currency.unwrap(currency1)).balanceOf(alice);
        vm.recordLogs();
        vm.prank(alice);
        decreaseLiquidity(tokenId, config, LIQUIDITY, "");
        _assertClassified(vm.getRecordedLogs(), alice, -int256(LIQUIDITY), 0, 1);
        assertEq(lpm.getPositionLiquidity(tokenId), 0);
        assertGt(IERC20(Currency.unwrap(currency0)).balanceOf(alice), before0);
        assertGt(IERC20(Currency.unwrap(currency1)).balanceOf(alice), before1);
        assertEq(posm.ownerOf(tokenId), alice);
    }

    function test_TransferInvalidatesOldEnrollmentUntilNewOwnerReenrolls() public {
        _approveBob();
        address newOwner = makeAddr("new owner");
        vm.prank(alice);
        posm.transferFrom(alice, newOwner, tokenId);
        vm.expectRevert(abi.encodeWithSelector(IPositionManager.NotApproved.selector, bob));
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, "");
        vm.prank(newOwner);
        posm.approve(bob, tokenId);
        vm.recordLogs();
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, "");
        _assertClassified(vm.getRecordedLogs(), bob, int256(LIQUIDITY), 0, 2);
        vm.expectRevert(CuratorPassport.UnauthorizedPositionOwner.selector);
        vm.prank(alice);
        passport.enrollPosition(address(lpm), tokenId, curatorId);
        vm.prank(newOwner);
        passport.enrollPosition(address(lpm), tokenId, curatorId);
        vm.recordLogs();
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, "");
        _assertActivity(vm.getRecordedLogs(), bob, int256(LIQUIDITY), 2);
    }

    function test_ZeroIncreaseAndDecreaseDoNotEmitActivity() public {
        _approveBob();
        vm.recordLogs();
        vm.prank(bob);
        increaseLiquidity(tokenId, config, 0, "");
        vm.prank(bob);
        decreaseLiquidity(tokenId, config, 0, "");
        assertEq(_activityCount(vm.getRecordedLogs()), 0);
        assertEq(lpm.getPositionLiquidity(tokenId), LIQUIDITY);
    }

    function test_RevertedSlippageOperationRollsBackLiquidityAndActivity() public {
        _approveBob();
        // Slippage validation runs after PoolManager has called the Hook.
        bytes memory calls = getIncreaseEncoded(tokenId, config, LIQUIDITY, 0, 0, "");
        vm.recordLogs();
        vm.expectPartialRevert(SlippageCheck.MaximumAmountExceeded.selector);
        vm.prank(bob);
        lpm.modifyLiquidities(calls, block.timestamp);
        assertEq(lpm.getPositionLiquidity(tokenId), LIQUIDITY);
        assertEq(_activityCount(vm.getRecordedLogs()), 0);
        assertEq(IMsgSender(address(lpm)).msgSender(), address(0));
    }

    function test_DecreaseToZeroThenEmptyBurnPreservesFinalAttribution() public {
        _approveBob();
        vm.recordLogs();
        vm.prank(bob);
        decreaseLiquidity(tokenId, config, LIQUIDITY, "");
        _assertActivity(vm.getRecordedLogs(), bob, -int256(LIQUIDITY), 1);
        assertEq(lpm.getPositionLiquidity(tokenId), 0);
        assertEq(posm.ownerOf(tokenId), alice);
        vm.recordLogs();
        vm.prank(alice);
        burn(tokenId, config, "");
        assertEq(_activityCount(vm.getRecordedLogs()), 0);
        vm.expectRevert(bytes("NOT_MINTED"));
        posm.ownerOf(tokenId);
    }

    function test_DirectBurnWithLiquidityAllowsExitAndIsUnattributable() public {
        _approveBob();
        uint256 before0 = IERC20(Currency.unwrap(currency0)).balanceOf(bob);
        uint256 before1 = IERC20(Currency.unwrap(currency1)).balanceOf(bob);
        vm.recordLogs();
        vm.prank(bob);
        burn(tokenId, config, "");
        Vm.Log[] memory logs = vm.getRecordedLogs();
        _assertClassified(logs, bob, -int256(LIQUIDITY), 0, 2);
        assertGt(IERC20(Currency.unwrap(currency0)).balanceOf(bob), before0);
        assertGt(IERC20(Currency.unwrap(currency1)).balanceOf(bob), before1);
        vm.expectRevert(bytes("NOT_MINTED"));
        posm.ownerOf(tokenId);
        // Burn does not mutate Passport enrollment. Readers must join NFT lifecycle.
        bytes32 key = passport.computePositionKey(address(lpm), tokenId);
        assertTrue(passport.getEnrollment(key).active);
    }

    function test_LPDirectBurnAfterRevocationStillReturnsLiquidity() public {
        _revokeBob();
        uint256 before0 = IERC20(Currency.unwrap(currency0)).balanceOf(alice);
        vm.recordLogs();
        vm.prank(alice);
        burn(tokenId, config, "");
        _assertClassified(vm.getRecordedLogs(), alice, -int256(LIQUIDITY), 0, 2);
        assertGt(IERC20(Currency.unwrap(currency0)).balanceOf(alice), before0);
        vm.expectRevert(bytes("NOT_MINTED"));
        posm.ownerOf(tokenId);
    }

    function test_OnlyPoolManagerMayCallActiveHookCallbacks() public {
        ModifyLiquidityParams memory params = ModifyLiquidityParams(-120, 120, int256(LIQUIDITY), bytes32(tokenId));
        vm.expectRevert(bytes4(keccak256("NotPoolManager()")));
        passportHook.beforeAddLiquidity(address(lpm), config.poolKey, params, "");
        vm.expectRevert(bytes4(keccak256("NotPoolManager()")));
        passportHook.beforeRemoveLiquidity(address(lpm), config.poolKey, params, "");
    }

    function test_UntrustedManagerCannotGenerateAttributedActivity() public {
        ModifyLiquidityParams memory params = ModifyLiquidityParams(-120, 120, int256(LIQUIDITY), bytes32(tokenId));
        vm.expectRevert(CuratorPassportHook.UnauthorizedPositionManager.selector);
        vm.prank(address(manager));
        passportHook.beforeAddLiquidity(bob, config.poolKey, params, "");
    }

    function test_AccruedFeesAreSeparateAndRemovalDeltasMatchSettlement() public {
        _approveBob();
        swap(config.poolKey, true, -int256(1e14), "");
        (uint256 before0, uint256 before1) = _balances(bob);
        vm.recordLogs();
        vm.prank(bob);
        decreaseLiquidity(tokenId, config, LIQUIDITY / 2, "");
        ActivityPayload memory data = _assertClassified(vm.getRecordedLogs(), bob, -int256(LIQUIDITY / 2), 1, 0);
        _assertBalanceDeltas(data, bob, before0, before1);
        assertGt(data.feesAccrued0, 0);
        assertEq(data.feesAccrued1, 0);
        assertGt(int256(data.amount0) - int256(data.feesAccrued0), 0, "token0 principal received");
        assertGt(int256(data.amount1) - int256(data.feesAccrued1), 0, "token1 principal received");
    }

    function test_FeesCanMakeAdditionNetToken0PositiveWithoutChangingOperationType() public {
        _approveBob();
        swap(config.poolKey, true, -int256(1e14), "");
        (uint256 before0, uint256 before1) = _balances(bob);
        vm.recordLogs();
        vm.prank(bob);
        increaseLiquidity(tokenId, config, 1e10, "");
        ActivityPayload memory data = _assertClassified(vm.getRecordedLogs(), bob, int256(1e10), 1, 0);
        _assertBalanceDeltas(data, bob, before0, before1);
        assertGt(data.feesAccrued0, 0);
        assertGt(data.amount0, 0, "accrued fees exceed token0 principal payment");
        assertLt(int256(data.amount0) - int256(data.feesAccrued0), 0);
        assertLt(data.amount1, 0);
        assertEq(data.activityType, 0, "still a liquidity addition");
    }

    function test_ZeroLiquidityFeeCollectionRemainsOutsideActivityHistory() public {
        _approveBob();
        swap(config.poolKey, true, -int256(1e14), "");
        (uint256 before0,) = _balances(bob);
        vm.recordLogs();
        vm.prank(bob);
        decreaseLiquidity(tokenId, config, 0, "");
        assertEq(_activityCount(vm.getRecordedLogs()), 0);
        (uint256 after0,) = _balances(bob);
        assertGt(after0, before0, "fee collection actually happened");
        assertEq(lpm.getPositionLiquidity(tokenId), LIQUIDITY);
    }

    function test_ExplicitCuratorIntentSucceedsForExactEnrollment() public {
        _approveBob();
        vm.recordLogs();
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, abi.encode(curatorId, uint64(1)));
        _assertActivity(vm.getRecordedLogs(), bob, int256(LIQUIDITY), 1);
    }

    function test_ExplicitIntentRejectsWrongCurator() public {
        _approveBob();
        _expectHookRevert(IHooks.beforeAddLiquidity.selector, CuratorPassportHook.InvalidCuratorAttribution.selector);
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, abi.encode(bytes32(uint256(42)), uint64(1)));
    }

    function test_ExplicitIntentRejectsStaleEnrollmentVersion() public {
        _approveBob();
        vm.prank(alice);
        passport.unenrollPosition(address(lpm), tokenId);
        vm.prank(alice);
        passport.enrollPosition(address(lpm), tokenId, curatorId);
        _expectHookRevert(IHooks.beforeAddLiquidity.selector, CuratorPassportHook.InvalidCuratorAttribution.selector);
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, abi.encode(curatorId, uint64(1)));
        vm.recordLogs();
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, abi.encode(curatorId, uint64(3)));
        _assertActivity(vm.getRecordedLogs(), bob, int256(LIQUIDITY), 3);
    }

    function test_ExplicitIntentAfterRevocationRevertsRatherThanDowngrading() public {
        _approveBob();
        _revokeBob();
        vm.recordLogs();
        _expectHookRevert(IHooks.beforeAddLiquidity.selector, CuratorPassportHook.InvalidCuratorAttribution.selector);
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, abi.encode(curatorId, uint64(1)));
        assertEq(_activityCount(vm.getRecordedLogs()), 0);
        assertEq(lpm.getPositionLiquidity(tokenId), LIQUIDITY);
    }

    function test_LPExplicitCuratorIntentFailsButOrdinaryExitSucceeds() public {
        _expectHookRevert(IHooks.beforeRemoveLiquidity.selector, CuratorPassportHook.InvalidCuratorAttribution.selector);
        vm.prank(alice);
        decreaseLiquidity(tokenId, config, LIQUIDITY, abi.encode(curatorId, uint64(1)));
        vm.recordLogs();
        vm.prank(alice);
        decreaseLiquidity(tokenId, config, LIQUIDITY, "");
        _assertClassified(vm.getRecordedLogs(), alice, -int256(LIQUIDITY), 0, 1);
    }

    function test_MalformedIntentRejectedWithoutEvidence() public {
        _approveBob();
        vm.recordLogs();
        _expectHookRevert(IHooks.beforeAddLiquidity.selector, CuratorPassportHook.InvalidHookData.selector);
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, hex"010203");
        assertEq(_activityCount(vm.getRecordedLogs()), 0);
    }

    function test_ExplicitBurnIntentCannotBypassMissingOwnership() public {
        _approveBob();
        _expectHookRevert(IHooks.beforeRemoveLiquidity.selector, CuratorPassportHook.InvalidCuratorAttribution.selector);
        vm.prank(bob);
        burn(tokenId, config, abi.encode(curatorId, uint64(1)));
        assertEq(posm.ownerOf(tokenId), alice, "revert restores NFT ownership");
        vm.recordLogs();
        vm.prank(alice);
        burn(tokenId, config, "");
        _assertClassified(vm.getRecordedLogs(), alice, -int256(LIQUIDITY), 0, 2);
    }

    function test_OwnerWhoIsAuthorizedCuratorUsesCuratorClassificationFirst() public {
        vm.prank(alice);
        posm.transferFrom(alice, bob, tokenId);
        vm.prank(bob);
        passport.enrollPosition(address(lpm), tokenId, curatorId);
        vm.recordLogs();
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, "");
        _assertActivity(vm.getRecordedLogs(), bob, int256(LIQUIDITY), 2);
    }

    function test_CurrentVerificationFlagIsRequiredForCuratorClassification() public {
        _approveBob();
        // The prototype has no verification revocation API. Simulate an
        // unverified registry response to exercise this otherwise unreachable guard.
        vm.mockCall(
            address(passport),
            abi.encodeWithSelector(passport.curators.selector, curatorId),
            abi.encode(true, false, uint64(block.timestamp), uint32(2))
        );
        vm.recordLogs();
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, "");
        _assertClassified(vm.getRecordedLogs(), bob, int256(LIQUIDITY), 0, 2);
        vm.clearMockedCalls();
    }

    function test_TransferAwayAndBackCanRestoreUnchangedEnrollmentEligibility() public {
        address temporaryOwner = makeAddr("temporary owner");
        vm.prank(alice);
        posm.transferFrom(alice, temporaryOwner, tokenId);
        vm.prank(temporaryOwner);
        posm.transferFrom(temporaryOwner, alice, tokenId);
        _approveBob();
        vm.recordLogs();
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, "");
        _assertActivity(vm.getRecordedLogs(), bob, int256(LIQUIDITY), 1);
    }

    function test_MultipleOperationsEmitSeparateAfterRecordsWithoutContextLeakage() public {
        _approveBob();
        bytes memory calls = _twoOperationPlan(false);
        vm.recordLogs();
        vm.prank(bob);
        lpm.modifyLiquidities(calls, block.timestamp);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(_activityCount(logs), 2);
        uint256 found;
        bool coreEventSeen;
        bytes32 coreTopic = keccak256("ModifyLiquidity(bytes32,address,int24,int24,int256,bytes32)");
        for (uint256 i; i < logs.length; i++) {
            if (logs[i].emitter == address(manager) && logs[i].topics[0] == coreTopic) coreEventSeen = true;
            if (logs[i].emitter != address(passportHook) || logs[i].topics[0] != ACTIVITY_TOPIC) continue;
            assertTrue(coreEventSeen, "activity must follow Core execution");
            coreEventSeen = false;
            ActivityPayload memory data = abi.decode(logs[i].data, (ActivityPayload));
            assertEq(data.liquidityDelta, found == 0 ? int256(LIQUIDITY / 2) : -int256(LIQUIDITY / 4));
            assertEq(data.activityType, found == 0 ? 0 : 1);
            assertEq(data.attributionType, 0);
            assertEq(data.enrollmentVersion, 1);
            assertEq(data.operator, bob);
            assertEq(logs[i].topics[1], curatorId);
            found++;
        }
        assertEq(lpm.getPositionLiquidity(tokenId), LIQUIDITY + LIQUIDITY / 4);
    }

    function test_LaterBatchFailureRollsBackEarlierActivityEvidence() public {
        _approveBob();
        bytes memory calls = _twoOperationPlan(true);
        vm.recordLogs();
        vm.expectPartialRevert(SlippageCheck.MinimumAmountInsufficient.selector);
        vm.prank(bob);
        lpm.modifyLiquidities(calls, block.timestamp);
        assertEq(_activityCount(vm.getRecordedLogs()), 0);
        assertEq(lpm.getPositionLiquidity(tokenId), LIQUIDITY);
    }

    function test_UnenrolledOwnerMintIsClassifiedAsLP() public {
        tokenId = lpm.nextTokenId();
        (uint256 before0, uint256 before1) = _balances(alice);
        vm.recordLogs();
        vm.prank(alice);
        mint(config, LIQUIDITY, alice, "");
        ActivityPayload memory data = _assertClassified(vm.getRecordedLogs(), alice, int256(LIQUIDITY), 0, 1);
        _assertBalanceDeltas(data, alice, before0, before1);
        assertEq(posm.ownerOf(tokenId), alice);
    }

    function test_UnenrolledOwnerIncreaseHasZeroCuratorAndVersion() public {
        vm.prank(alice);
        passport.unenrollPosition(address(lpm), tokenId);
        vm.recordLogs();
        vm.prank(alice);
        increaseLiquidity(tokenId, config, LIQUIDITY, "");
        _assertClassified(vm.getRecordedLogs(), alice, int256(LIQUIDITY), 0, 1);
    }

    function test_AfterCallbacksAuthenticateBothPoolAndPositionManager() public {
        ModifyLiquidityParams memory params = ModifyLiquidityParams(-120, 120, int256(LIQUIDITY), bytes32(tokenId));
        vm.expectRevert(bytes4(keccak256("NotPoolManager()")));
        passportHook.afterAddLiquidity(
            address(lpm), config.poolKey, params, BalanceDelta.wrap(0), BalanceDelta.wrap(0), ""
        );
        vm.expectRevert(bytes4(keccak256("NotPoolManager()")));
        passportHook.afterRemoveLiquidity(
            address(lpm), config.poolKey, params, BalanceDelta.wrap(0), BalanceDelta.wrap(0), ""
        );
        vm.expectRevert(CuratorPassportHook.UnauthorizedPositionManager.selector);
        vm.prank(address(manager));
        passportHook.afterAddLiquidity(bob, config.poolKey, params, BalanceDelta.wrap(0), BalanceDelta.wrap(0), "");
        vm.expectRevert(CuratorPassportHook.UnauthorizedPositionManager.selector);
        vm.prank(address(manager));
        passportHook.afterRemoveLiquidity(bob, config.poolKey, params, BalanceDelta.wrap(0), BalanceDelta.wrap(0), "");
    }

    function test_BatchAcrossPositionsDoesNotLeakCuratorClassification() public {
        _approveBob();
        uint256 secondToken = lpm.nextTokenId();
        vm.prank(bob);
        mint(config, LIQUIDITY, bob, "");
        Plan memory plan = Planner.init();
        plan.add(
            Actions.INCREASE_LIQUIDITY,
            abi.encode(tokenId, LIQUIDITY / 2, type(uint128).max, type(uint128).max, bytes(""))
        );
        plan.add(Actions.DECREASE_LIQUIDITY, abi.encode(secondToken, LIQUIDITY / 4, uint128(0), uint128(0), bytes("")));
        bytes memory calls = plan.finalizeModifyLiquidityWithClose(config.poolKey);
        vm.recordLogs();
        vm.prank(bob);
        lpm.modifyLiquidities(calls, block.timestamp);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(_activityCount(logs), 2);
        uint256 found;
        for (uint256 i; i < logs.length; i++) {
            if (logs[i].emitter != address(passportHook) || logs[i].topics[0] != ACTIVITY_TOPIC) continue;
            ActivityPayload memory data = abi.decode(logs[i].data, (ActivityPayload));
            assertEq(data.operator, bob);
            assertEq(data.poolId, PoolId.unwrap(config.poolKey.toId()));
            assertEq(logs[i].topics[1], found == 0 ? curatorId : bytes32(0));
            assertEq(data.attributionType, found == 0 ? 0 : 1);
            assertEq(data.enrollmentVersion, found == 0 ? 1 : 0);
            assertEq(uint256(logs[i].topics[3]), found == 0 ? tokenId : secondToken);
            assertEq(logs[i].topics[2], passport.computePositionKey(address(lpm), found == 0 ? tokenId : secondToken));
            found++;
        }
    }

    function _expectHookRevert(bytes4 callback, bytes4 reason) internal {
        // Core wraps Hook errors; assert its complete envelope and inner cause.
        vm.expectRevert(
            abi.encodeWithSelector(
                CustomRevert.WrappedError.selector,
                address(passportHook),
                callback,
                abi.encodeWithSelector(reason),
                abi.encodeWithSelector(Hooks.HookCallFailed.selector)
            )
        );
    }

    function _twoOperationPlan(bool failSecond) internal view returns (bytes memory) {
        Plan memory plan = Planner.init();
        plan.add(
            Actions.INCREASE_LIQUIDITY,
            abi.encode(tokenId, LIQUIDITY / 2, type(uint128).max, type(uint128).max, bytes(""))
        );
        plan.add(
            Actions.DECREASE_LIQUIDITY,
            abi.encode(tokenId, LIQUIDITY / 4, failSecond ? type(uint128).max : uint128(0), uint128(0), bytes(""))
        );
        return plan.finalizeModifyLiquidityWithClose(config.poolKey);
    }

    function _balances(address wallet) internal view returns (uint256 amount0, uint256 amount1) {
        return
            (IERC20(Currency.unwrap(currency0)).balanceOf(wallet), IERC20(Currency.unwrap(currency1)).balanceOf(wallet));
    }

    function _assertBalanceDeltas(ActivityPayload memory data, address wallet, uint256 before0, uint256 before1)
        internal
        view
    {
        (uint256 after0, uint256 after1) = _balances(wallet);
        assertEq(int256(data.amount0), int256(after0) - int256(before0));
        assertEq(int256(data.amount1), int256(after1) - int256(before1));
    }

    function _revokeBob() internal {
        vm.prank(bobIdentityWallet);
        passport.revokeWallet(bob);
    }

    function _approveBob() internal {
        vm.prank(alice);
        posm.approve(bob, tokenId);
    }

    function _fundAndApprove(address wallet) internal {
        IERC20 token0 = IERC20(Currency.unwrap(currency0));
        IERC20 token1 = IERC20(Currency.unwrap(currency1));
        token0.transfer(wallet, 1e24);
        token1.transfer(wallet, 1e24);
        vm.startPrank(wallet);
        token0.approve(address(permit2), type(uint256).max);
        token1.approve(address(permit2), type(uint256).max);
        permit2.approve(address(token0), address(lpm), type(uint160).max, type(uint48).max);
        permit2.approve(address(token1), address(lpm), type(uint160).max, type(uint48).max);
        vm.stopPrank();
    }

    function _activityCount(Vm.Log[] memory logs) internal view returns (uint256 count) {
        for (uint256 i; i < logs.length; i++) {
            if (
                logs[i].emitter == address(passportHook) && logs[i].topics.length > 0
                    && logs[i].topics[0] == ACTIVITY_TOPIC
            ) count++;
        }
    }

    function _assertActivity(Vm.Log[] memory logs, address operator, int256 delta, uint64 version) internal view {
        _assertClassified(logs, operator, delta, version, 0);
    }

    function _assertClassified(
        Vm.Log[] memory logs,
        address operator,
        int256 delta,
        uint64 version,
        uint8 classification
    ) internal view returns (ActivityPayload memory data) {
        assertEq(_activityCount(logs), 1, "exactly one activity record");
        for (uint256 i; i < logs.length; i++) {
            if (
                logs[i].emitter != address(passportHook) || logs[i].topics.length == 0
                    || logs[i].topics[0] != ACTIVITY_TOPIC
            ) continue;
            assertEq(logs[i].topics[1], classification == 0 ? curatorId : bytes32(0));
            assertEq(logs[i].topics[2], passport.computePositionKey(address(lpm), tokenId));
            assertEq(uint256(logs[i].topics[3]), tokenId);
            data = abi.decode(logs[i].data, (ActivityPayload));
            assertEq(data.operator, operator);
            assertEq(data.activityType, delta > 0 ? 0 : 1);
            assertEq(data.liquidityDelta, delta);
            assertEq(data.tickLower, config.tickLower);
            assertEq(data.tickUpper, config.tickUpper);
            assertEq(data.enrollmentVersion, version);
            assertEq(data.poolId, PoolId.unwrap(config.poolKey.toId()));
            assertEq(data.attributionType, classification);
            return data;
        }
        revert("activity missing");
    }
}
