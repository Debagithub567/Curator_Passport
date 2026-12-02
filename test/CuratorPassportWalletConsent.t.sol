// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {CuratorPassport} from "../src/CuratorPassport.sol";

contract CuratorPassportWalletConsentTest is Test {
    CuratorPassport internal passport;
    address internal alice = address(0xA11CE);
    address internal bob = address(0xB0B);
    address internal target = address(0xCAFE);
    address internal peer = address(0xBEEF);
    bytes32 internal aliceId;
    bytes32 internal bobId;

    event WalletAuthorizationRequested(bytes32 indexed curatorId, address indexed wallet, address indexed requester);
    event WalletAuthorizationCancelled(bytes32 indexed curatorId, address indexed wallet);
    event WalletAuthorized(bytes32 indexed curatorId, address indexed wallet);

    function setUp() public {
        passport = new CuratorPassport(address(this));
        vm.prank(alice);
        aliceId = passport.registerCurator();
        vm.prank(bob);
        bobId = passport.registerCurator();
    }

    function test_RequestDoesNotCreateMembershipOrChangeCount() public {
        vm.expectEmit(true, true, true, true, address(passport));
        emit WalletAuthorizationRequested(aliceId, target, alice);
        _request(alice, target);
        assertEq(passport.walletToCuratorId(target), bytes32(0));
        assertEq(passport.getCurator(aliceId).walletCount, 1);
        (address requester, uint256 version) = passport.pendingWalletAuthorizations(target, aliceId);
        assertEq(requester, alice);
        assertEq(version, passport.walletAuthorizationVersion(alice));
    }

    function test_TargetExplicitlyAcceptsAndRequestIsConsumed() public {
        _request(alice, target);
        vm.expectEmit(true, true, false, true, address(passport));
        emit WalletAuthorized(aliceId, target);
        _accept(target, aliceId);
        assertEq(passport.walletToCuratorId(target), aliceId);
        assertEq(passport.getCurator(aliceId).walletCount, 2);
        (address requester,) = passport.pendingWalletAuthorizations(target, aliceId);
        assertEq(requester, address(0));
    }

    function test_UnsolicitedInvitationDoesNotBlockIndependentRegistration() public {
        _request(alice, target);
        vm.prank(target);
        bytes32 ownId = passport.registerCurator();
        assertEq(passport.walletToCuratorId(target), ownId);
        vm.expectRevert(CuratorPassport.WalletAlreadyAuthorized.selector);
        _accept(target, aliceId);
    }

    function test_IndependentInvitationsCannotOverwriteEachOther() public {
        _request(alice, target);
        _request(bob, target);
        _accept(target, aliceId);
        assertEq(passport.walletToCuratorId(target), aliceId);
        vm.expectRevert(CuratorPassport.WalletAlreadyAuthorized.selector);
        _accept(target, bobId);
    }

    function test_WrongTargetCannotAcceptInvitation() public {
        _request(alice, target);
        vm.expectRevert(CuratorPassport.InvalidWalletAuthorization.selector);
        _accept(peer, aliceId);
    }

    function test_MissingAndUnknownInvitationsAreRejected() public {
        vm.expectRevert(CuratorPassport.InvalidWalletAuthorization.selector);
        _accept(target, aliceId);
        vm.expectRevert(CuratorPassport.InvalidWalletAuthorization.selector);
        _accept(target, bytes32(uint256(123)));
    }

    function test_WrongCuratorInvitationCannotBeAccepted() public {
        _request(alice, target);
        vm.expectRevert(CuratorPassport.InvalidWalletAuthorization.selector);
        _accept(target, bobId);
    }

    function test_RevokedRequesterInvalidatesPendingInvitation() public {
        _request(alice, peer);
        _accept(peer, aliceId);
        _request(alice, target);
        vm.prank(peer);
        passport.revokeWallet(alice);
        vm.expectRevert(CuratorPassport.InvalidWalletAuthorization.selector);
        _accept(target, aliceId);
    }

    function test_ReaddingRequesterDoesNotReviveOldInvitation() public {
        _request(alice, peer);
        _accept(peer, aliceId);
        _request(alice, target);
        vm.prank(peer);
        passport.revokeWallet(alice);
        _request(peer, alice);
        _accept(alice, aliceId);
        vm.expectRevert(CuratorPassport.InvalidWalletAuthorization.selector);
        _accept(target, aliceId);
        // A fresh request from the newly authorized membership is valid.
        _request(alice, target);
        _accept(target, aliceId);
        assertEq(passport.walletToCuratorId(target), aliceId);
    }

    function test_RequesterChangingCuratorInvalidatesOldInvitation() public {
        _request(alice, target);
        vm.prank(alice);
        passport.revokeWallet(alice);
        _request(bob, alice);
        _accept(alice, bobId);
        vm.expectRevert(CuratorPassport.InvalidWalletAuthorization.selector);
        _accept(target, aliceId);
    }

    function test_CancellationInvalidatesInvitationAndEmitsEvent() public {
        _request(alice, target);
        vm.expectEmit(true, true, false, true, address(passport));
        emit WalletAuthorizationCancelled(aliceId, target);
        vm.prank(alice);
        passport.cancelWalletAuthorization(target);
        vm.expectRevert(CuratorPassport.InvalidWalletAuthorization.selector);
        _accept(target, aliceId);
    }

    function test_OtherCuratorCannotCancelInvitation() public {
        _request(alice, target);
        vm.expectRevert(CuratorPassport.InvalidWalletAuthorization.selector);
        vm.prank(bob);
        passport.cancelWalletAuthorization(target);
        _accept(target, aliceId);
    }

    function test_NonmemberCannotCancelInvitation() public {
        vm.expectRevert(CuratorPassport.UnauthorizedCuratorWallet.selector);
        vm.prank(target);
        passport.cancelWalletAuthorization(peer);
    }

    function test_ConsumedInvitationCannotBeReplayedAfterRevocation() public {
        _request(alice, target);
        _accept(target, aliceId);
        vm.prank(alice);
        passport.revokeWallet(target);
        vm.expectRevert(CuratorPassport.InvalidWalletAuthorization.selector);
        _accept(target, aliceId);
    }

    function test_ExistingMembershipCannotBeReassignedByAcceptance() public {
        _request(alice, target);
        _accept(target, aliceId);
        vm.expectRevert(CuratorPassport.WalletAlreadyAuthorized.selector);
        _request(bob, target);
        vm.expectRevert(CuratorPassport.WalletAlreadyAuthorized.selector);
        _accept(target, bobId);
    }

    function _request(address requester, address wallet) internal {
        vm.prank(requester);
        passport.authorizeWallet(wallet);
    }

    function _accept(address wallet, bytes32 curatorId) internal {
        vm.prank(wallet);
        passport.acceptWalletAuthorization(curatorId);
    }
}
