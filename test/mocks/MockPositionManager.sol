
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

/// @notice Minimal ERC-721 ownership mock for Passport unit tests.
/// @dev This is not a real Uniswap PositionManager.
contract MockPositionManager {
    mapping(uint256 => address) private owners;

    function mint(address owner, uint256 tokenId) external {
        require(owner != address(0), "Invalid owner");
        require(owners[tokenId] == address(0), "Token already exists");

        owners[tokenId] = owner;
    }

    function transferFrom(
        address from,
        address to,
        uint256 tokenId
    ) external {
        require(owners[tokenId] == from, "Not token owner");
        require(to != address(0), "Invalid recipient");

        owners[tokenId] = to;
    }

    function ownerOf(uint256 tokenId) external view returns (address) {
        address owner = owners[tokenId];

        require(owner != address(0), "Token does not exist");

        return owner;
    }
}
