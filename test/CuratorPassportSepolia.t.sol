// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "../lib/v4-periphery/lib/v4-core/lib/forge-std/src/Test.sol";
import {Vm} from "../lib/v4-periphery/lib/v4-core/lib/forge-std/src/Vm.sol";
import {MockERC20} from "../lib/v4-periphery/lib/v4-core/lib/solmate/src/test/utils/mocks/MockERC20.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolIdLibrary, PoolId} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {CustomRevert} from "@uniswap/v4-core/src/libraries/CustomRevert.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {IERC721} from "forge-std/interfaces/IERC721.sol";
import {IPositionManager} from "v4-periphery/src/interfaces/IPositionManager.sol";
import {IMsgSender} from "v4-periphery/src/interfaces/IMsgSender.sol";
import {IAllowanceTransfer} from "permit2/src/interfaces/IAllowanceTransfer.sol";
import {LiquidityOperations} from "v4-periphery/test/shared/LiquidityOperations.sol";
import {PositionConfig} from "v4-periphery/test/shared/PositionConfig.sol";
import {HookMiner} from "v4-periphery/test/shared/HookMiner.sol";
import {CuratorPassport} from "../src/CuratorPassport.sol";
import {CuratorPassportHook} from "../src/CuratorPassportHook.sol";
import {ActivityPayload} from "./fixtures/ActivityPayload.sol";

/// @notice All deployments/pranks occur only in Forge's isolated EVM. No broadcast cheatcodes.
contract CuratorPassportSepoliaTest is Test, LiquidityOperations {
    using PoolIdLibrary for PoolKey;
    address constant POOL = 0xE03A1074c86CFeDd5C142C4F04F1a1536e203543;
    address constant POSM = 0x429ba70129df741B2Ca2a85BC3A2a3328e5c09b4;
    address constant PERMIT2 = 0x000000000022D473030F116dDEE9F6B43aC78BA3;
    address constant FACTORY = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    bytes32 constant TOPIC = keccak256(
        "LiquidityActivity(bytes32,bytes32,uint256,address,uint8,int256,int24,int24,uint64,bytes32,int128,int128,int128,int128,uint8)"
    );
    bytes32 constant TRANSFER = keccak256("Transfer(address,address,uint256)");
    uint256 constant L = 1e18;
    CuratorPassport passport;
    CuratorPassportHook hook;
    PositionConfig config;
    MockERC20 t0;
    MockERC20 t1;
    address lp = address(0xA11CE);
    address identity = address(0xB0B);
    address operator = address(0xCAFE);
    bytes32 curator;
    uint256 id;

    function setUp() public {
        string memory rpc = vm.envOr("SEPOLIA_RPC_URL", string(""));
        if (bytes(rpc).length == 0) {
            vm.skip(true);
            return;
        }
        vm.createSelectFork(rpc, vm.envOr("SEPOLIA_FORK_BLOCK", uint256(12262297)));
        assertEq(block.chainid, 11155111);
        assertEq(TickMath.getSqrtPriceAtTick(-120), 78754240422856966435523493930);
        assertEq(TickMath.getSqrtPriceAtTick(120), 79704936542881920863903188246);
        assertEq(POOL.codehash, 0x09930125a49f5b95caf8052991cc14d1240dca8b43f42b899115b86867e4bce1);
        assertEq(POSM.codehash, 0xcffd746f78c2b50aafd19076bbe9c48f14446e5248fc5d76b9b4896610e51aab);
        assertEq(PERMIT2.codehash, 0x96d9f5c3f0fb0423426b7f970186235b7347027f4e5c19c40c412b7d97fc3751);
        assertEq(FACTORY.codehash, 0x2fa86add0aed31f33a762c9d88e807c475bd51d0f52bd0955754b2608f7e4989);
        assertEq(
            FACTORY.code,
            hex"7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf3"
        );
        lpm = IPositionManager(POSM);
        assertEq(address(lpm.poolManager()), POOL);
        (bool ok, bytes memory result) = POSM.staticcall(abi.encodeWithSignature("permit2()"));
        assertTrue(ok);
        assertEq(abi.decode(result, (address)), PERMIT2);
        passport =
            CuratorPassport(deployCode("out/CuratorPassport.sol/CuratorPassport.json", abi.encode(address(this))));
        bytes memory code = vm.getCode("out/CuratorPassportHook.sol/CuratorPassportHook.json");
        bytes memory args = abi.encode(POOL, address(passport), POSM);
        (address predicted, bytes32 salt) = HookMiner.find(FACTORY, uint160(0x0f00), code, args);
        assertEq(predicted.code.length, 0);
        (ok, result) = FACTORY.call(abi.encodePacked(salt, code, args));
        assertTrue(ok);
        assertEq(result.length, 20);
        hook = CuratorPassportHook(predicted);
        assertEq(uint160(predicted) & 0x3fff, 0x0f00);
        assertEq(address(hook.poolManager()), POOL);
        assertEq(address(hook.passport()), address(passport));
        assertEq(address(hook.positionManager()), POSM);
        t0 = MockERC20(
            deployCode("out/mocks/MockERC20.sol/MockERC20.json", abi.encode("Curator DEMO Dollar", "CPDUSD", uint8(18)))
        );
        t1 = MockERC20(
            deployCode("out/mocks/MockERC20.sol/MockERC20.json", abi.encode("Curator DEMO Ether", "CPDETH", uint8(18)))
        );
        if (address(t0) > address(t1)) (t0, t1) = (t1, t0);
        PoolKey memory key =
            PoolKey(Currency.wrap(address(t0)), Currency.wrap(address(t1)), 3000, 60, IHooks(predicted));
        config = PositionConfig(key, -120, 120);
        IPoolManager(POOL).initialize(key, uint160(1) << 96);
        _deadline = block.timestamp + 600;
        _fund(lp);
        _fund(operator);
        vm.prank(identity);
        curator = passport.registerCurator();
        passport.verifyCurator(curator);
        vm.prank(identity);
        passport.authorizeWallet(operator);
        assertEq(passport.walletToCuratorId(operator), bytes32(0));
        vm.prank(operator);
        passport.acceptWalletAuthorization(curator);
        vm.recordLogs();
        vm.prank(lp);
        lpm.modifyLiquidities(getMintEncoded(config, L, uint128(1e17), uint128(1e17), lp, ""), _deadline);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        for (uint256 i; i < logs.length; i++) {
            if (
                logs[i].emitter == POSM && logs[i].topics.length == 4 && logs[i].topics[0] == TRANSFER
                    && logs[i].topics[1] == 0
            ) {
                assertEq(address(uint160(uint256(logs[i].topics[2]))), lp);
                id = uint256(logs[i].topics[3]);
            }
        }
        assertGt(id, 0); // Receipt-derived; never predict public IDs.
        _assertEvent(logs, lp, int256(L), 0, 1); // Ownership already exists during mint.
        assertEq(IERC721(POSM).ownerOf(id), lp);
        vm.prank(lp);
        passport.enrollPosition(POSM, id, curator);
        assertEq(IERC721(POSM).getApproved(id), address(0));
    }

    function test_SepoliaStrictAddRemoveAndSeparateApproval() public {
        vm.expectRevert(abi.encodeWithSelector(IPositionManager.NotApproved.selector, operator));
        vm.prank(operator);
        increaseLiquidity(id, config, L, "");
        vm.prank(lp);
        IERC721(POSM).approve(operator, id);
        uint256 b0 = t0.balanceOf(operator);
        uint256 b1 = t1.balanceOf(operator);
        vm.recordLogs();
        vm.prank(operator);
        lpm.modifyLiquidities(
            getIncreaseEncoded(id, config, L, uint128(1e17), uint128(1e17), abi.encode(curator, uint64(1))), _deadline
        );
        ActivityPayload memory a = _assertEvent(vm.getRecordedLogs(), operator, int256(L), 1, 0);
        assertEq(int256(t0.balanceOf(operator)) - int256(b0), int256(a.amount0));
        assertEq(int256(t1.balanceOf(operator)) - int256(b1), int256(a.amount1));
        vm.recordLogs();
        vm.prank(operator);
        lpm.modifyLiquidities(
            getDecreaseEncoded(id, config, L / 2, uint128(1e15), uint128(1e15), abi.encode(curator, uint64(1))),
            _deadline
        );
        a = _assertEvent(vm.getRecordedLogs(), operator, -int256(L / 2), 1, 0);
        assertGt(a.amount0, 0);
        assertGt(a.amount1, 0);
        assertEq(lpm.getPositionLiquidity(id), L + L / 2);
        assertEq(IMsgSender(POSM).msgSender(), address(0));
        (PoolKey memory key,) = lpm.getPoolAndPositionInfo(id);
        assertEq(PoolId.unwrap(key.toId()), PoolId.unwrap(config.poolKey.toId()));
    }

    function test_SepoliaStaleIntentRejectedAndLPExitAfterRevocation() public {
        vm.prank(lp);
        IERC721(POSM).approve(operator, id);
        _expectIntentFailure(IHooks.beforeAddLiquidity.selector);
        vm.prank(operator);
        increaseLiquidity(id, config, L, abi.encode(curator, uint64(2)));
        assertEq(lpm.getPositionLiquidity(id), L);
        vm.prank(identity);
        passport.revokeWallet(operator);
        _expectIntentFailure(IHooks.beforeAddLiquidity.selector);
        vm.prank(operator);
        increaseLiquidity(id, config, L, abi.encode(curator, uint64(1)));
        uint256 before0 = t0.balanceOf(lp);
        vm.recordLogs();
        vm.prank(lp);
        decreaseLiquidity(id, config, L, "");
        _assertEvent(vm.getRecordedLogs(), lp, -int256(L), 0, 1);
        assertEq(lpm.getPositionLiquidity(id), 0);
        assertGt(t0.balanceOf(lp), before0);
        assertEq(IERC721(POSM).getApproved(id), operator); // Registry revocation is independent.
    }

    function test_SepoliaBurnOwnershipAndStrictIntentRollback() public {
        vm.prank(lp);
        IERC721(POSM).approve(operator, id);
        _expectIntentFailure(IHooks.beforeRemoveLiquidity.selector);
        vm.prank(operator);
        burn(id, config, abi.encode(curator, uint64(1)));
        assertEq(IERC721(POSM).ownerOf(id), lp);
        vm.recordLogs();
        vm.prank(lp);
        burn(id, config, "");
        _assertEvent(vm.getRecordedLogs(), lp, -int256(L), 0, 2);
        vm.expectRevert();
        IERC721(POSM).ownerOf(id);
    }

    function _fund(address who) internal {
        t0.mint(who, 1e21);
        t1.mint(who, 1e21);
        vm.startPrank(who);
        t0.approve(PERMIT2, 1e20);
        t1.approve(PERMIT2, 1e20);
        IAllowanceTransfer(PERMIT2).approve(address(t0), POSM, uint160(1e20), uint48(block.timestamp + 3600));
        IAllowanceTransfer(PERMIT2).approve(address(t1), POSM, uint160(1e20), uint48(block.timestamp + 3600));
        vm.stopPrank();
    }

    function _expectIntentFailure(bytes4 callback) internal {
        vm.expectRevert(
            abi.encodeWithSelector(
                CustomRevert.WrappedError.selector,
                address(hook),
                callback,
                abi.encodeWithSelector(CuratorPassportHook.InvalidCuratorAttribution.selector),
                abi.encodeWithSelector(Hooks.HookCallFailed.selector)
            )
        );
    }

    function _assertEvent(Vm.Log[] memory logs, address who, int256 delta, uint64 version, uint8 kind)
        internal
        view
        returns (ActivityPayload memory a)
    {
        uint256 count;
        for (uint256 i; i < logs.length; i++) {
            if (logs[i].emitter != address(hook) || logs[i].topics[0] != TOPIC) continue;
            count++;
            assertEq(logs[i].topics.length, 4);
            assertEq(logs[i].topics[1], kind == 0 ? curator : bytes32(0));
            assertEq(logs[i].topics[2], passport.computePositionKey(POSM, id));
            assertEq(uint256(logs[i].topics[3]), id);
            a = abi.decode(logs[i].data, (ActivityPayload));
            assertEq(a.operator, who);
            assertEq(a.activityType, delta > 0 ? 0 : 1);
            assertEq(a.liquidityDelta, delta);
            assertEq(a.tickLower, -120);
            assertEq(a.tickUpper, 120);
            assertEq(a.enrollmentVersion, version);
            assertEq(a.poolId, PoolId.unwrap(config.poolKey.toId()));
            assertEq(a.attributionType, kind);
            assertEq(a.feesAccrued0, 0);
            assertEq(a.feesAccrued1, 0);
        }
        assertEq(count, 1);
    }
}
