
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {Test} from "forge-std/Test.sol";
import {CuratorPassport} from "../src/CuratorPassport.sol";
import {MockPositionManager} from "./mocks/MockPositionManager.sol";
contract CuratorPassportTest is Test {
    CuratorPassport passport;
    MockPositionManager positionManager;

    address constant ADMIN = address(1);
    address constant VERIFIER = address(2);
    address constant ALICE = address(3);
    address constant BOB = address(4);

    function setUp() public {
    vm.prank(ADMIN);
    passport = new CuratorPassport(VERIFIER);

    positionManager = new MockPositionManager();
    }

    function registerVerifiedCurator() internal returns (bytes32 curatorId) {
    vm.prank(ALICE);
    curatorId = passport.registerCurator();

    vm.prank(VERIFIER);
    passport.verifyCurator(curatorId);
    }
    // Test 1: A wallet can successfully register as a curator.
    function test_RegisterCuratorSuccessfully() public {
        vm.prank(ALICE);
        bytes32 curatorId = passport.registerCurator();

        CuratorPassport.Curator memory curator =
            passport.getCurator(curatorId);

        assertTrue(curator.registered);
    }

    // Test 2: The registering wallet becomes the initial authorized wallet.
    function test_RegisterCuratorAssignsInitialWallet() public {
        vm.prank(ALICE);
        bytes32 curatorId = passport.registerCurator();

        assertEq(
            passport.walletToCuratorId(ALICE),
            curatorId
        );
    }

    // Test 3: A newly registered curator starts unverified.
    function test_RegisterCuratorStartsUnverified() public {
        vm.prank(ALICE);
        bytes32 curatorId = passport.registerCurator();

        CuratorPassport.Curator memory curator =
            passport.getCurator(curatorId);

        assertFalse(curator.verified);
    }

    // Test 4: The same wallet cannot register twice.
    function test_RegisterCuratorRejectsDuplicateWallet() public {
        vm.prank(ALICE);
        passport.registerCurator();

        vm.prank(ALICE);
        vm.expectRevert(
            CuratorPassport.CuratorAlreadyRegistered.selector
        );
        passport.registerCurator();
    }

    // Test 5: Different wallets receive different curator IDs.
    function test_RegisterCuratorGeneratesUniqueIds() public {
        vm.prank(ALICE);
        bytes32 aliceId = passport.registerCurator();

        vm.prank(BOB);
        bytes32 bobId = passport.registerCurator();

        assertNotEq(aliceId, bobId);
    }


    // Test 6: Curator can authorize another wallet.
    function test_AuthorizeWalletSuccessfully() public {
        vm.prank(ALICE);
        bytes32 curatorId = passport.registerCurator();

        vm.prank(ALICE);
        passport.authorizeWallet(BOB);

        assertEq(passport.walletToCuratorId(BOB), curatorId);
    }

    // Test 7: Wallet count increases after authorization.
    function test_AuthorizeWalletIncrementsCount() public {
        vm.prank(ALICE);
        bytes32 curatorId = passport.registerCurator();

        vm.prank(ALICE);
        passport.authorizeWallet(BOB);

        CuratorPassport.Curator memory curator =
            passport.getCurator(curatorId);

        assertEq(curator.walletCount, 2);
    }

    // Test 8: Zero address cannot be authorized.
    function test_AuthorizeWalletRejectsZeroAddress() public {
        vm.prank(ALICE);
        passport.registerCurator();

        vm.prank(ALICE);
        vm.expectRevert(CuratorPassport.InvalidWallet.selector);
        passport.authorizeWallet(address(0));
    }

    // Test 9: An already authorized wallet cannot be added again.
    function test_AuthorizeWalletRejectsDuplicate() public {
        vm.prank(ALICE);
        passport.registerCurator();

        vm.prank(ALICE);
        passport.authorizeWallet(BOB);

        vm.prank(ALICE);
        vm.expectRevert(
            CuratorPassport.WalletAlreadyAuthorized.selector
        );
        passport.authorizeWallet(BOB);
    }

    // Test 10: An unauthorized wallet cannot authorize another wallet.
    function test_AuthorizeWalletRejectsUnauthorizedCaller() public {
        vm.prank(ALICE);
        passport.registerCurator();

        vm.prank(BOB);
        vm.expectRevert(
            CuratorPassport.UnauthorizedCuratorWallet.selector
        );
        passport.authorizeWallet(address(5));
    }

    // Test 11: Curator can revoke an authorized wallet.
    function test_RevokeWalletSuccessfully() public {
        vm.prank(ALICE);
        passport.registerCurator();

        vm.prank(ALICE);
        passport.authorizeWallet(BOB);

        vm.prank(ALICE);
        passport.revokeWallet(BOB);

        assertEq(passport.walletToCuratorId(BOB), bytes32(0));
    }

    // Test 12: Wallet count decreases after revocation.
    function test_RevokeWalletDecrementsCount() public {
        vm.prank(ALICE);
        bytes32 curatorId = passport.registerCurator();

        vm.prank(ALICE);
        passport.authorizeWallet(BOB);

        vm.prank(ALICE);
        passport.revokeWallet(BOB);

        CuratorPassport.Curator memory curator =
            passport.getCurator(curatorId);

        assertEq(curator.walletCount, 1);
    }

    // Test 13: A curator cannot revoke an unrelated wallet.
    function test_RevokeWalletRejectsUnauthorizedWallet() public {
        vm.prank(ALICE);
        passport.registerCurator();

        vm.prank(ALICE);
        vm.expectRevert(
            CuratorPassport.WalletNotAuthorized.selector
        );
        passport.revokeWallet(BOB);
    }


    // Test 14: Authorized verifier can verify a curator.
    function test_VerifyCuratorSuccessfully() public {
        vm.prank(ALICE);
        bytes32 curatorId = passport.registerCurator();

        vm.prank(VERIFIER);
        passport.verifyCurator(curatorId);

        CuratorPassport.Curator memory curator =
            passport.getCurator(curatorId);

        assertTrue(curator.verified);
    }

    // Test 15: Unauthorized wallet cannot verify a curator.
    function test_VerifyCuratorRejectsUnauthorizedVerifier() public {
        vm.prank(ALICE);
        bytes32 curatorId = passport.registerCurator();

        vm.prank(BOB);
        vm.expectRevert(
            CuratorPassport.UnauthorizedVerifier.selector
        );
        passport.verifyCurator(curatorId);
    }

    // Test 16: An unknown curator cannot be verified.
    function test_VerifyCuratorRejectsUnknownCurator() public {
        bytes32 unknownCuratorId = keccak256("UNKNOWN");

        vm.prank(VERIFIER);
        vm.expectRevert(
            CuratorPassport.CuratorNotFound.selector
        );
        passport.verifyCurator(unknownCuratorId);
    }

    // Test 17: An already verified curator cannot be verified again.
    function test_VerifyCuratorRejectsAlreadyVerified() public {
        vm.prank(ALICE);
        bytes32 curatorId = passport.registerCurator();

        vm.prank(VERIFIER);
        passport.verifyCurator(curatorId);

        vm.prank(VERIFIER);
        vm.expectRevert(
            CuratorPassport.CuratorAlreadyVerified.selector
        );
        passport.verifyCurator(curatorId);
    }


    // Test 18: Current NFT owner can enroll a position.
    function test_EnrollPositionSuccessfully() public {
        bytes32 curatorId = registerVerifiedCurator();

        positionManager.mint(ALICE, 1);

        vm.prank(ALICE);
        passport.enrollPosition(
            address(positionManager),
            1,
            curatorId
        );

        bytes32 positionKey = passport.computePositionKey(
            address(positionManager),
            1
        );

        CuratorPassport.Enrollment memory enrollment =
            passport.getEnrollment(positionKey);

        assertTrue(enrollment.active);
        assertEq(enrollment.curatorId, curatorId);
        assertEq(enrollment.enrolledOwner, ALICE);
    }

    // Test 19: A wallet that does not own the NFT cannot enroll it.
    function test_EnrollPositionRejectsUnauthorizedOwner() public {
        bytes32 curatorId = registerVerifiedCurator();

        positionManager.mint(ALICE, 1);

        vm.prank(BOB);
        vm.expectRevert(
            CuratorPassport.UnauthorizedPositionOwner.selector
        );

        passport.enrollPosition(
            address(positionManager),
            1,
            curatorId
        );
    }

    // Test 20: An unverified curator cannot enroll a position.
    function test_EnrollPositionRejectsUnverifiedCurator() public {
        vm.prank(ALICE);
        bytes32 curatorId = passport.registerCurator();

        positionManager.mint(ALICE, 1);

        vm.prank(ALICE);
        vm.expectRevert(
            CuratorPassport.CuratorNotVerified.selector
        );

        passport.enrollPosition(
            address(positionManager),
            1,
            curatorId
        );
    }

    // Test 21: A nonexistent curator cannot enroll a position.
    function test_EnrollPositionRejectsUnknownCurator() public {
        positionManager.mint(ALICE, 1);

        bytes32 unknownCuratorId = keccak256("UNKNOWN");

        vm.prank(ALICE);
        vm.expectRevert(
            CuratorPassport.CuratorNotFound.selector
        );

        passport.enrollPosition(
            address(positionManager),
            1,
            unknownCuratorId
        );
    }

    // Test 22: A zero PositionManager address is rejected.
    function test_EnrollPositionRejectsZeroPositionManager() public {
        bytes32 curatorId = registerVerifiedCurator();

        vm.prank(ALICE);
        vm.expectRevert(
            CuratorPassport.InvalidPositionManager.selector
        );

        passport.enrollPosition(
            address(0),
            1,
            curatorId
        );
    }

    // Test 23: An already enrolled position cannot be enrolled again.
    function test_EnrollPositionRejectsDuplicateEnrollment() public {
        bytes32 curatorId = registerVerifiedCurator();

        positionManager.mint(ALICE, 1);

        vm.prank(ALICE);
        passport.enrollPosition(
            address(positionManager),
            1,
            curatorId
        );

        vm.prank(ALICE);
        vm.expectRevert(
            CuratorPassport.PositionAlreadyEnrolled.selector
        );

        passport.enrollPosition(
            address(positionManager),
            1,
            curatorId
        );
    }

    // Test 24: First enrollment starts at version 1.
    function test_EnrollPositionStartsAtVersionOne() public {
        bytes32 curatorId = registerVerifiedCurator();

        positionManager.mint(ALICE, 1);

        vm.prank(ALICE);
        passport.enrollPosition(
            address(positionManager),
            1,
            curatorId
        );

        bytes32 positionKey = passport.computePositionKey(
            address(positionManager),
            1
        );

        CuratorPassport.Enrollment memory enrollment =
            passport.getEnrollment(positionKey);

        assertEq(enrollment.version, 1);
    }

    // Test 25: Current owner can successfully unenroll a position.
    function test_UnenrollPositionSuccessfully() public {
        bytes32 curatorId = registerVerifiedCurator();

        positionManager.mint(ALICE, 1);

        vm.prank(ALICE);
        passport.enrollPosition(
            address(positionManager),
            1,
            curatorId
        );

        vm.prank(ALICE);
        passport.unenrollPosition(
            address(positionManager),
            1
        );

        bytes32 positionKey = passport.computePositionKey(
            address(positionManager),
            1
        );

        CuratorPassport.Enrollment memory enrollment =
            passport.getEnrollment(positionKey);

        assertFalse(enrollment.active);
        assertEq(enrollment.version, 2);
    }

    // Test 26: A wallet that does not own the NFT cannot unenroll it.
    function test_UnenrollPositionRejectsUnauthorizedOwner() public {
        bytes32 curatorId = registerVerifiedCurator();

        positionManager.mint(ALICE, 1);

        vm.prank(ALICE);
        passport.enrollPosition(
            address(positionManager),
            1,
            curatorId
        );

        vm.prank(BOB);
        vm.expectRevert(
            CuratorPassport.UnauthorizedPositionOwner.selector
        );

        passport.unenrollPosition(
            address(positionManager),
            1
        );
    }

    // Test 27: An inactive position cannot be unenrolled again.
    function test_UnenrollPositionRejectsAlreadyUnenrolled() public {
        bytes32 curatorId = registerVerifiedCurator();

        positionManager.mint(ALICE, 1);

        vm.prank(ALICE);
        passport.enrollPosition(
            address(positionManager),
            1,
            curatorId
        );

        vm.prank(ALICE);
        passport.unenrollPosition(
            address(positionManager),
            1
        );

        vm.prank(ALICE);
        vm.expectRevert(
            CuratorPassport.PositionNotEnrolled.selector
        );

        passport.unenrollPosition(
            address(positionManager),
            1
        );
    }

    // Test 28: Re-enrollment after unenrollment increments the version.
    function test_ReenrollPositionIncrementsVersion() public {
        bytes32 curatorId = registerVerifiedCurator();

        positionManager.mint(ALICE, 1);

        vm.prank(ALICE);
        passport.enrollPosition(
            address(positionManager),
            1,
            curatorId
        );

        vm.prank(ALICE);
        passport.unenrollPosition(
            address(positionManager),
            1
        );

        vm.prank(ALICE);
        passport.enrollPosition(
            address(positionManager),
            1,
            curatorId
        );

        bytes32 positionKey = passport.computePositionKey(
            address(positionManager),
            1
        );

        CuratorPassport.Enrollment memory enrollment =
            passport.getEnrollment(positionKey);

        assertTrue(enrollment.active);
        assertEq(enrollment.version, 3);
    }

    // Test 29: New NFT owner can replace a stale enrollment.
    function test_ReenrollPositionAfterOwnershipTransfer() public {
        bytes32 curatorId = registerVerifiedCurator();

        positionManager.mint(ALICE, 1);

        vm.prank(ALICE);
        passport.enrollPosition(
            address(positionManager),
            1,
            curatorId
        );

        positionManager.transferFrom(ALICE, BOB, 1);

        vm.prank(BOB);
        passport.enrollPosition(
            address(positionManager),
            1,
            curatorId
        );

        bytes32 positionKey = passport.computePositionKey(
            address(positionManager),
            1
        );

        CuratorPassport.Enrollment memory enrollment =
            passport.getEnrollment(positionKey);

        assertTrue(enrollment.active);
        assertEq(enrollment.enrolledOwner, BOB);
        assertEq(enrollment.version, 2);
    }
    
    
    // ---------------------------------------------------------------
    // Additional position enrollment edge-case tests
    // ---------------------------------------------------------------

    function test_EnrollPositionRejectsInvalidPositionOwner() public {
        bytes32 curatorId = registerVerifiedCurator();

        vm.expectRevert(CuratorPassport.InvalidPositionOwner.selector);
        vm.prank(ALICE);
        passport.enrollPosition(address(positionManager), 999, curatorId);
    }

    function test_UnenrollPositionRejectsZeroPositionManager() public {
        vm.expectRevert(CuratorPassport.InvalidPositionManager.selector);
        vm.prank(ALICE);
        passport.unenrollPosition(address(0), 1);
    }

    function test_UnenrollPositionRejectsInvalidPositionOwner() public {
        vm.expectRevert(CuratorPassport.InvalidPositionOwner.selector);
        vm.prank(ALICE);
        passport.unenrollPosition(address(positionManager), 999);
    }

    function test_PreviousOwnerCannotReenrollAfterTransfer() public {
        bytes32 curatorId = registerVerifiedCurator();

        positionManager.mint(ALICE, 1);

        vm.prank(ALICE);
        passport.enrollPosition(address(positionManager), 1, curatorId);

        positionManager.transferFrom(ALICE, BOB, 1);

        vm.expectRevert(CuratorPassport.UnauthorizedPositionOwner.selector);
        vm.prank(ALICE);
        passport.enrollPosition(address(positionManager), 1, curatorId);
    }

    function test_NewOwnerCanEnrollTransferredPosition() public {
        bytes32 curatorId = registerVerifiedCurator();

        positionManager.mint(ALICE, 1);

        vm.prank(ALICE);
        passport.enrollPosition(address(positionManager), 1, curatorId);

        positionManager.transferFrom(ALICE, BOB, 1);

        vm.prank(BOB);
        bytes32 bobCuratorId = passport.registerCurator();

        vm.prank(VERIFIER);
        passport.verifyCurator(bobCuratorId);

        vm.prank(BOB);
        passport.enrollPosition(address(positionManager), 1, bobCuratorId);

        CuratorPassport.Enrollment memory enrollment =
            passport.getEnrollment(
                passport.computePositionKey(address(positionManager), 1)
            );

        assertEq(enrollment.curatorId, bobCuratorId);
        assertEq(enrollment.enrolledOwner, BOB);
        assertEq(enrollment.version, 2);
        assertTrue(enrollment.active);
    }

    function test_RevokedWalletCannotAuthorizeAnotherWallet() public {
        vm.prank(ALICE);
        passport.registerCurator();

        vm.prank(ALICE);
        passport.authorizeWallet(BOB);

        vm.prank(ALICE);
        passport.revokeWallet(ALICE);

        vm.expectRevert(CuratorPassport.UnauthorizedCuratorWallet.selector);
        vm.prank(ALICE);
        passport.authorizeWallet(address(5));
    }

    function test_RevokedWalletCannotRevokeAnotherWallet() public {
        vm.prank(ALICE);
        passport.registerCurator();

        vm.prank(ALICE);
        passport.authorizeWallet(BOB);

        vm.prank(ALICE);
        passport.revokeWallet(ALICE);

        vm.expectRevert(CuratorPassport.UnauthorizedCuratorWallet.selector);
        vm.prank(ALICE);
        passport.revokeWallet(BOB);
    }

    function test_WalletCannotBeAuthorizedByTwoCurators() public {
        vm.prank(ALICE);
        passport.registerCurator();

        vm.prank(BOB);
        passport.registerCurator();

        vm.prank(ALICE);
        passport.authorizeWallet(address(5));

        vm.expectRevert(CuratorPassport.WalletAlreadyAuthorized.selector);
        vm.prank(BOB);
        passport.authorizeWallet(address(5));
    }

    function test_CuratorWalletCountAfterMultipleRevocations() public {
        vm.prank(ALICE);
        bytes32 curatorId = passport.registerCurator();

        vm.prank(ALICE);
        passport.authorizeWallet(BOB);

        vm.prank(ALICE);
        passport.authorizeWallet(address(5));

        vm.prank(ALICE);
        passport.revokeWallet(BOB);

        vm.prank(ALICE);
        passport.revokeWallet(address(5));

        CuratorPassport.Curator memory curator =
            passport.getCurator(curatorId);

        assertTrue(curator.registered);
        assertFalse(curator.verified);
        assertEq(curator.walletCount, 1);
        assertGt(curator.registeredAt, 0);
    }

    function test_UnenrolledPositionCannotBeEnrolledByPreviousOwner() public {
        bytes32 curatorId = registerVerifiedCurator();

        positionManager.mint(ALICE, 1);

        vm.prank(ALICE);
        passport.enrollPosition(address(positionManager), 1, curatorId);

        vm.prank(ALICE);
        passport.unenrollPosition(address(positionManager), 1);

        positionManager.transferFrom(ALICE, BOB, 1);

        vm.expectRevert(CuratorPassport.UnauthorizedPositionOwner.selector);
        vm.prank(ALICE);
        passport.enrollPosition(address(positionManager), 1, curatorId);
    }

    function test_ReenrollmentPreservesPositionKey() public {
        bytes32 curatorId = registerVerifiedCurator();

        positionManager.mint(ALICE, 1);

        bytes32 positionKey =
            passport.computePositionKey(address(positionManager), 1);

        vm.prank(ALICE);
        passport.enrollPosition(address(positionManager), 1, curatorId);

        vm.prank(ALICE);
        passport.unenrollPosition(address(positionManager), 1);

        vm.prank(ALICE);
        passport.enrollPosition(address(positionManager), 1, curatorId);

        CuratorPassport.Enrollment memory enrollment =
            passport.getEnrollment(positionKey);

        assertEq(enrollment.curatorId, curatorId);
        assertEq(enrollment.enrolledOwner, ALICE);
        assertEq(enrollment.version, 3);
        assertTrue(enrollment.active);
    }

    function test_DifferentPositionManagersHaveDifferentPositionKeys() public {
        MockPositionManager secondPositionManager =
            new MockPositionManager();

        bytes32 firstKey =
            passport.computePositionKey(address(positionManager), 1);

        bytes32 secondKey =
            passport.computePositionKey(address(secondPositionManager), 1);

        assertNotEq(firstKey, secondKey);
    }




}
