// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

// Compile canonical bytecode separately from test contracts, using the pinned
// periphery's IR/500-runs profile. The fixture deploys this artifact unchanged.
import {PositionManager} from "v4-periphery/src/PositionManager.sol";

/// @dev Abstract artifact anchor, never deployed. Inheriting the canonical
/// implementation makes Foundry emit its artifact in the separate IR profile.
abstract contract CanonicalArtifacts is PositionManager {}
