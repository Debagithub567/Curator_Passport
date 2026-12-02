// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Deployers} from "@uniswap/v4-core/test/utils/Deployers.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {Vm} from "../lib/v4-periphery/lib/v4-core/lib/forge-std/src/Vm.sol";
import {IERC20} from "forge-std/interfaces/IERC20.sol";
import {IERC721} from "forge-std/interfaces/IERC721.sol";
import {IMsgSender} from "v4-periphery/src/interfaces/IMsgSender.sol";
import {IPositionManager} from "v4-periphery/src/interfaces/IPositionManager.sol";
import {LiquidityOperations} from "v4-periphery/test/shared/LiquidityOperations.sol";
import {PositionConfig} from "v4-periphery/test/shared/PositionConfig.sol";
import {HookMiner} from "v4-periphery/test/shared/HookMiner.sol";
import {DeployPermit2} from "permit2/test/utils/DeployPermit2.sol";
import {IAllowanceTransfer} from "permit2/src/interfaces/IAllowanceTransfer.sol";
import {CuratorPassport} from "../src/CuratorPassport.sol";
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
    address internal verifier;
    bytes32 internal curatorId;
    uint256 internal tokenId;
    uint256 internal constant LIQUIDITY = 1e18;
    bytes32 internal constant ACTIVITY_TOPIC =
        keccak256("CuratorLiquidityActivity(bytes32,bytes32,uint256,address,uint8,int256,int24,int24,uint64)");

    function setUp() public {
        alice = makeAddr("Alice");
        bob = makeAddr("Bob");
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
        passport = new CuratorPassport(verifier);
        bytes memory args = abi.encode(manager, address(passport), address(lpm));
        (address predicted, bytes32 salt) =
            HookMiner.find(address(this), uint160(0x0F00), type(CuratorPassportHook).creationCode, args);
        passportHook = new CuratorPassportHook{salt: salt}(manager, address(passport), address(lpm));
        assertEq(address(passportHook), predicted);
        assertEq(uint160(address(passportHook)) & uint160(0x3fff), uint160(0x0f00));
        PoolKey memory key = PoolKey(currency0, currency1, 3000, 60, IHooks(address(passportHook)));
        manager.initialize(key, uint160(1) << 96);
        config = PositionConfig(key, -120, 120);
        _fundAndApprove(alice);
        _fundAndApprove(bob);
        vm.prank(bob);
        curatorId = passport.registerCurator();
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
        vm.recordLogs();
        vm.prank(bob);
        increaseLiquidity(tokenId, config, LIQUIDITY, "");
        _assertActivity(vm.getRecordedLogs(), bob, int256(LIQUIDITY), 1);
        assertEq(lpm.getPositionLiquidity(tokenId), 2 * LIQUIDITY);
        assertEq(IMsgSender(address(lpm)).msgSender(), address(0), "execution context must clear");
    }

    function test_CanonicalApprovedDecreaseAttributesExactContext() public {
        _approveBob();
        vm.recordLogs();
        vm.prank(bob);
        decreaseLiquidity(tokenId, config, LIQUIDITY / 2, "");
        _assertActivity(vm.getRecordedLogs(), bob, -int256(LIQUIDITY / 2), 1);
        assertEq(lpm.getPositionLiquidity(tokenId), LIQUIDITY / 2);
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
        assertEq(_activityCount(logs), 1);
        for (uint256 i; i < logs.length; i++) {
            if (
                logs[i].emitter != address(passportHook) || logs[i].topics.length == 0
                    || logs[i].topics[0] != ACTIVITY_TOPIC
            ) continue;
            assertEq(logs[i].topics[1], curatorId);
            assertEq(logs[i].topics[2], passport.computePositionKey(address(lpm), tokenId));
            assertEq(uint256(logs[i].topics[3]), tokenId);
            assertEq(
                logs[i].data,
                abi.encode(operator, uint8(delta > 0 ? 0 : 1), delta, config.tickLower, config.tickUpper, version)
            );
        }
    }
}
