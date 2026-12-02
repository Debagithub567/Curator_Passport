// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {ImmutableState} from "v4-periphery/src/base/ImmutableState.sol";

import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";

import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {ModifyLiquidityParams, SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {BalanceDelta, BalanceDeltaLibrary} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {BeforeSwapDelta} from "@uniswap/v4-core/src/types/BeforeSwapDelta.sol";

interface ICuratorPassport {
    function computePositionKey(address positionManager, uint256 tokenId) external view returns (bytes32);

    function isAuthorizedWallet(address wallet, bytes32 curatorId) external view returns (bool);

    function curators(bytes32 curatorId) external view returns (bool registered, bool verified, uint64, uint32);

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
    using PoolIdLibrary for PoolKey;
    using BalanceDeltaLibrary for BalanceDelta;

    // ------------------------------------------------------------
    // Errors
    // ------------------------------------------------------------

    error ZeroAddress();
    error UnauthorizedPositionManager();
    error UnsupportedHookCallback();
    error InvalidHookData();
    error InvalidCuratorAttribution();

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

    enum AttributionType {
        CURATOR,
        LP,
        UNATTRIBUTABLE
    }

    struct Attribution {
        bytes32 curatorId;
        uint64 enrollmentVersion;
        address operator;
        AttributionType attributionType;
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
        bytes32 poolId;
        int128 amount0;
        int128 amount1;
        int128 feesAccrued0;
        int128 feesAccrued1;
        AttributionType attributionType;
    }

    /// @notice One record per nonzero supported liquidity change. Amounts are
    /// caller deltas (principal + fees), signed from PositionManager's perspective.
    /// Fees are reported separately; amounts minus fees give principal deltas.
    event LiquidityActivity(
        bytes32 indexed curatorId,
        bytes32 indexed positionKey,
        uint256 indexed tokenId,
        address operator,
        ActivityType activityType,
        int256 liquidityDelta,
        int24 tickLower,
        int24 tickUpper,
        uint64 enrollmentVersion,
        bytes32 poolId,
        int128 amount0,
        int128 amount1,
        int128 feesAccrued0,
        int128 feesAccrued1,
        AttributionType attributionType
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

    function beforeAddLiquidity(
        address sender,
        PoolKey calldata,
        ModifyLiquidityParams calldata params,
        bytes calldata hookData
    ) external view override onlyPoolManager returns (bytes4) {
        _validatePositionManager(sender);
        _validateIntent(_classify(uint256(params.salt)), hookData);
        return IHooks.beforeAddLiquidity.selector;
    }

    function afterAddLiquidity(
        address sender,
        PoolKey calldata key,
        ModifyLiquidityParams calldata params,
        BalanceDelta delta,
        BalanceDelta feesAccrued,
        bytes calldata hookData
    ) external override onlyPoolManager returns (bytes4, BalanceDelta) {
        _validatePositionManager(sender);
        _recordActivity(key, params, delta, feesAccrued, hookData);
        return (IHooks.afterAddLiquidity.selector, BalanceDeltaLibrary.ZERO_DELTA);
    }

    function beforeRemoveLiquidity(
        address sender,
        PoolKey calldata,
        ModifyLiquidityParams calldata params,
        bytes calldata hookData
    ) external view override onlyPoolManager returns (bytes4) {
        _validatePositionManager(sender);
        _validateIntent(_classify(uint256(params.salt)), hookData);
        return IHooks.beforeRemoveLiquidity.selector;
    }

    function afterRemoveLiquidity(
        address sender,
        PoolKey calldata key,
        ModifyLiquidityParams calldata params,
        BalanceDelta delta,
        BalanceDelta feesAccrued,
        bytes calldata hookData
    ) external override onlyPoolManager returns (bytes4, BalanceDelta) {
        _validatePositionManager(sender);
        _recordActivity(key, params, delta, feesAccrued, hookData);
        return (IHooks.afterRemoveLiquidity.selector, BalanceDeltaLibrary.ZERO_DELTA);
    }

    // ------------------------------------------------------------
    // Attribution logic
    // ------------------------------------------------------------

    function _classify(uint256 tokenId) internal view returns (Attribution memory attribution) {
        attribution.operator = positionManager.msgSender();
        attribution.attributionType = AttributionType.UNATTRIBUTABLE;
        if (attribution.operator == address(0)) return attribution;

        address owner = address(0);
        try positionManager.ownerOf(tokenId) returns (address currentOwner) {
            owner = currentOwner;
        } catch {
            // Canonical burn destroys the NFT before either liquidity callback.
            // Missing ownership must never be accepted as curator authorization.
            return attribution;
        }
        if (owner == address(0)) return attribution;

        bytes32 positionKey = passport.computePositionKey(address(positionManager), tokenId);
        (bytes32 curatorId, address enrolledOwner, uint64 version, bool active) = passport.getEnrollment(positionKey);
        if (
            active && version != 0 && owner == enrolledOwner
                && passport.isAuthorizedWallet(attribution.operator, curatorId)
        ) {
            (bool registered, bool verified,,) = passport.curators(curatorId);
            if (registered && verified) {
                attribution.curatorId = curatorId;
                attribution.enrollmentVersion = version;
                attribution.attributionType = AttributionType.CURATOR;
                return attribution;
            }
        }
        if (attribution.operator == owner) attribution.attributionType = AttributionType.LP;
    }

    /// @dev Empty data permits automatic classification. Nonempty data must be
    /// abi.encode(expectedCuratorId, uint64(expectedEnrollmentVersion)); it is an
    /// explicit request for CURATOR classification, never a source of authority.
    function _validateIntent(Attribution memory attribution, bytes calldata hookData) internal pure {
        if (hookData.length == 0) return;
        if (hookData.length != 64) revert InvalidHookData();
        (bytes32 expectedCuratorId, uint64 expectedVersion) = abi.decode(hookData, (bytes32, uint64));
        if (
            attribution.attributionType != AttributionType.CURATOR || expectedCuratorId == bytes32(0)
                || attribution.curatorId != expectedCuratorId || attribution.enrollmentVersion != expectedVersion
        ) revert InvalidCuratorAttribution();
    }

    function _recordActivity(
        PoolKey calldata key,
        ModifyLiquidityParams calldata params,
        BalanceDelta delta,
        BalanceDelta feesAccrued,
        bytes calldata hookData
    ) internal {
        // Pinned PoolManager performs no external calls between before/after
        // liquidity callbacks. Re-read the same authenticated state instead of
        // caching context that could leak between batched operations.
        Attribution memory attribution = _classify(uint256(params.salt));
        _validateIntent(attribution, hookData);
        // Fee-only pokes are deliberately outside this liquidity-change history.
        if (params.liquidityDelta == 0) return;

        ActivityEventData memory data;
        data.curatorId = attribution.curatorId;
        data.positionKey = passport.computePositionKey(address(positionManager), uint256(params.salt));
        data.tokenId = uint256(params.salt);
        data.operator = attribution.operator;
        data.activityType = params.liquidityDelta > 0 ? ActivityType.LiquidityAdded : ActivityType.LiquidityRemoved;
        data.liquidityDelta = params.liquidityDelta;
        data.tickLower = params.tickLower;
        data.tickUpper = params.tickUpper;
        data.enrollmentVersion = attribution.enrollmentVersion;
        data.poolId = PoolId.unwrap(key.toId());
        data.amount0 = delta.amount0();
        data.amount1 = delta.amount1();
        data.feesAccrued0 = feesAccrued.amount0();
        data.feesAccrued1 = feesAccrued.amount1();
        data.attributionType = attribution.attributionType;
        _emitActivity(data);
    }

    function _emitActivity(ActivityEventData memory data) internal {
        emit LiquidityActivity(
            data.curatorId,
            data.positionKey,
            data.tokenId,
            data.operator,
            data.activityType,
            data.liquidityDelta,
            data.tickLower,
            data.tickUpper,
            data.enrollmentVersion,
            data.poolId,
            data.amount0,
            data.amount1,
            data.feesAccrued0,
            data.feesAccrued1,
            data.attributionType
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
