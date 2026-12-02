// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @dev Nonindexed fields of LiquidityActivity, in final ABI order.
struct ActivityPayload {
    address operator;
    uint8 activityType;
    int256 liquidityDelta;
    int24 tickLower;
    int24 tickUpper;
    uint64 enrollmentVersion;
    bytes32 poolId;
    int128 amount0;
    int128 amount1;
    int128 feesAccrued0;
    int128 feesAccrued1;
    uint8 attributionType;
}
