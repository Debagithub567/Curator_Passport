// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {ImmutableState} from "v4-periphery/src/base/ImmutableState.sol";

import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";

import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {ModifyLiquidityParams, SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {BalanceDelta, BalanceDeltaLibrary} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {BeforeSwapDelta} from "@uniswap/v4-core/src/types/BeforeSwapDelta.sol";

interface ICuratorPassport {
    function computePositionKey(address positionManager, uint256 tokenId) external view returns (bytes32);

    function isAuthorizedWallet(address wallet, bytes32 curatorId) external view returns (bool);

    function getEnrollment(bytes32 positionKey)
        external
        view
        returns (bytes32 curatorId, address enrolledOwner, uint64 version, bool active);
}

interface IPositionManager {
    function msgSender() external view returns (address);

    function ownerOf(uint256 tokenId) external view returns (address);
}

contract CuratorPassportHook is ImmutableState, IHooks {
    using Hooks for IHooks;

    // ------------------------------------------------------------
    // Errors
    // ------------------------------------------------------------

    error ZeroAddress();
    error UnauthorizedPositionManager();
    error UnsupportedHookCallback();

    // ------------------------------------------------------------
    // Immutable configuration
    // ------------------------------------------------------------

    ICuratorPassport public immutable passport;
    IPositionManager public immutable positionManager;

    // ------------------------------------------------------------
    // Activity types and events
    // ------------------------------------------------------------

    enum ActivityType {
        LiquidityAdded,
        LiquidityRemoved
    }

    struct ActivityEventData {
        bytes32 curatorId;
        bytes32 positionKey;
        uint256 tokenId;
        address operator;
        ActivityType activityType;
        int256 liquidityDelta;
        int24 tickLower;
        int24 tickUpper;
        uint64 enrollmentVersion;
    }

    event CuratorLiquidityActivity(
        bytes32 indexed curatorId,
        bytes32 indexed positionKey,
        uint256 indexed tokenId,
        address operator,
        ActivityType activityType,
        int256 liquidityDelta,
        int24 tickLower,
        int24 tickUpper,
        uint64 enrollmentVersion
    );

    // ------------------------------------------------------------
    // Constructor
    // ------------------------------------------------------------

    constructor(IPoolManager _poolManager, address _passport, address _positionManager) ImmutableState(_poolManager) {
        if (address(_poolManager) == address(0) || _passport == address(0) || _positionManager == address(0)) {
            revert ZeroAddress();
        }

        passport = ICuratorPassport(_passport);
        positionManager = IPositionManager(_positionManager);

        // Enable only the four liquidity callbacks.
        // The deployed Hook address must have permission bits 0x0F00.
        IHooks(address(this))
            .validateHookPermissions(
                Hooks.Permissions({
                    beforeInitialize: false,
                    afterInitialize: false,
                    beforeAddLiquidity: true,
                    afterAddLiquidity: true,
                    beforeRemoveLiquidity: true,
                    afterRemoveLiquidity: true,
                    beforeSwap: false,
                    afterSwap: false,
                    beforeDonate: false,
                    afterDonate: false,
                    beforeSwapReturnDelta: false,
                    afterSwapReturnDelta: false,
                    afterAddLiquidityReturnDelta: false,
                    afterRemoveLiquidityReturnDelta: false
                })
            );
    }

    // ------------------------------------------------------------
    // Liquidity callbacks
    // ------------------------------------------------------------

    function beforeAddLiquidity(address sender, PoolKey calldata, ModifyLiquidityParams calldata params, bytes calldata)
        external
        override
        onlyPoolManager
        returns (bytes4)
    {
        _validatePositionManager(sender);

        if (params.liquidityDelta > 0) {
            _recordIfAttributed(params, ActivityType.LiquidityAdded);
        }

        return IHooks.beforeAddLiquidity.selector;
    }

    function afterAddLiquidity(
        address,
        PoolKey calldata,
        ModifyLiquidityParams calldata,
        BalanceDelta,
        BalanceDelta,
        bytes calldata
    ) external override onlyPoolManager returns (bytes4, BalanceDelta) {
        return (IHooks.afterAddLiquidity.selector, BalanceDeltaLibrary.ZERO_DELTA);
    }

    function beforeRemoveLiquidity(
        address sender,
        PoolKey calldata,
        ModifyLiquidityParams calldata params,
        bytes calldata
    ) external override onlyPoolManager returns (bytes4) {
        _validatePositionManager(sender);

        if (params.liquidityDelta < 0) {
            _recordIfAttributed(params, ActivityType.LiquidityRemoved);
        }

        // Zero liquidity deltas are deliberately not recorded.
        return IHooks.beforeRemoveLiquidity.selector;
    }

    function afterRemoveLiquidity(
        address,
        PoolKey calldata,
        ModifyLiquidityParams calldata,
        BalanceDelta,
        BalanceDelta,
        bytes calldata
    ) external override onlyPoolManager returns (bytes4, BalanceDelta) {
        return (IHooks.afterRemoveLiquidity.selector, BalanceDeltaLibrary.ZERO_DELTA);
    }

    // ------------------------------------------------------------
    // Attribution logic
    // ------------------------------------------------------------

    function _recordIfAttributed(ModifyLiquidityParams calldata params, ActivityType activityType) internal {
        uint256 tokenId = uint256(params.salt);

        bytes32 positionKey = passport.computePositionKey(address(positionManager), tokenId);

        (bytes32 curatorId, address enrolledOwner, uint64 enrollmentVersion, bool active) =
            passport.getEnrollment(positionKey);

        if (!active || enrolledOwner == address(0)) {
            return;
        }

        try positionManager.ownerOf(tokenId) returns (address currentOwner) {
            if (currentOwner != enrolledOwner) {
                return;
            }
        } catch {
            return;
        }

        address operator = positionManager.msgSender();

        if (!passport.isAuthorizedWallet(operator, curatorId)) {
            return;
        }

        ActivityEventData memory data;

        data.curatorId = curatorId;
        data.positionKey = positionKey;
        data.tokenId = tokenId;
        data.operator = operator;
        data.activityType = activityType;
        data.liquidityDelta = params.liquidityDelta;
        data.tickLower = params.tickLower;
        data.tickUpper = params.tickUpper;
        data.enrollmentVersion = enrollmentVersion;

        _emitActivity(data);
    }

    function _emitActivity(ActivityEventData memory data) internal {
        emit CuratorLiquidityActivity(
            data.curatorId,
            data.positionKey,
            data.tokenId,
            data.operator,
            data.activityType,
            data.liquidityDelta,
            data.tickLower,
            data.tickUpper,
            data.enrollmentVersion
        );
    }

    // ------------------------------------------------------------
    // PositionManager validation
    // ------------------------------------------------------------

    function _validatePositionManager(address sender) internal view {
        if (sender != address(positionManager)) {
            revert UnauthorizedPositionManager();
        }
    }

    // ------------------------------------------------------------
    // Unsupported callbacks
    // ------------------------------------------------------------

    function beforeInitialize(address, PoolKey calldata, uint160) external pure override returns (bytes4) {
        revert UnsupportedHookCallback();
    }

    function afterInitialize(address, PoolKey calldata, uint160, int24) external pure override returns (bytes4) {
        revert UnsupportedHookCallback();
    }

    function beforeSwap(address, PoolKey calldata, SwapParams calldata, bytes calldata)
        external
        pure
        override
        returns (bytes4, BeforeSwapDelta, uint24)
    {
        revert UnsupportedHookCallback();
    }

    function afterSwap(address, PoolKey calldata, SwapParams calldata, BalanceDelta, bytes calldata)
        external
        pure
        override
        returns (bytes4, int128)
    {
        revert UnsupportedHookCallback();
    }

    function beforeDonate(address, PoolKey calldata, uint256, uint256, bytes calldata)
        external
        pure
        override
        returns (bytes4)
    {
        revert UnsupportedHookCallback();
    }

    function afterDonate(address, PoolKey calldata, uint256, uint256, bytes calldata)
        external
        pure
        override
        returns (bytes4)
    {
        revert UnsupportedHookCallback();
    }
}
