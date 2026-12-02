// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title CuratorPassport
/// @notice Curator identity, wallet authorization and position enrollment.
/// @dev Position enrollment records attribution intent. It does not grant
///      permissions to operate a Uniswap PositionManager NFT.
contract CuratorPassport {
    // =============================================================
    //                         ERRORS
    // =============================================================

    error UnauthorizedAdmin();
    error UnauthorizedVerifier();
    error CuratorAlreadyRegistered();
    error CuratorNotFound();
    error CuratorAlreadyVerified();
    error CuratorNotVerified();
    error InvalidWallet();
    error WalletAlreadyAuthorized();
    error WalletNotAuthorized();
    error InvalidWalletAuthorization();
    error WalletBelongsToAnotherCurator();
    error UnauthorizedCuratorWallet();
    error UnauthorizedPositionOwner();
    error PositionAlreadyEnrolled();
    error PositionNotEnrolled();
    error InvalidPositionManager();
    error InvalidPositionOwner();
    error InvalidEnrollmentVersion();

    // =============================================================
    //                         STRUCTS
    // =============================================================

    struct Curator {
        bool registered;
        bool verified;
        uint64 registeredAt;
        uint32 walletCount;
    }

    struct WalletAuthorizationRequest {
        address requester;
        uint256 requesterVersion;
    }

    struct Enrollment {
        bytes32 curatorId;
        address enrolledOwner;
        uint64 version;
        bool active;
    }

    // =============================================================
    //                         STORAGE
    // =============================================================

    address public admin;

    mapping(address => bool) public verifiers;

    uint256 public nextCuratorNumber = 1;

    mapping(bytes32 => Curator) public curators;

    /// @notice Each wallet can belong to at most one active curator.
    mapping(address => bytes32) public walletToCuratorId;

    /// @notice Incremented for every membership transition, invalidating old requests.
    mapping(address => uint256) public walletAuthorizationVersion;

    /// @notice Independent invitations cannot reserve a wallet or overwrite another curator's request.
    mapping(address => mapping(bytes32 => WalletAuthorizationRequest)) public pendingWalletAuthorizations;

    /// @notice Enrollment records indexed by deterministic position key.
    mapping(bytes32 => Enrollment) private enrollments;

    // =============================================================
    //                          EVENTS
    // =============================================================

    event AdminTransferred(address indexed previousAdmin, address indexed newAdmin);

    event VerifierUpdated(address indexed verifier, bool authorized);

    event CuratorRegistered(bytes32 indexed curatorId, address indexed initialWallet);

    event CuratorVerified(bytes32 indexed curatorId, address indexed verifier);

    event WalletAuthorizationRequested(bytes32 indexed curatorId, address indexed wallet, address indexed requester);

    event WalletAuthorizationCancelled(bytes32 indexed curatorId, address indexed wallet);

    event WalletAuthorized(bytes32 indexed curatorId, address indexed wallet);

    event WalletRevoked(bytes32 indexed curatorId, address indexed wallet);

    event PositionEnrolled(
        bytes32 indexed positionKey, bytes32 indexed curatorId, address indexed owner, uint64 enrollmentVersion
    );

    event PositionUnenrolled(bytes32 indexed positionKey, bytes32 indexed curatorId, uint64 enrollmentVersion);

    // =============================================================
    //                       CONSTRUCTOR
    // =============================================================

    constructor(address initialVerifier) {
        if (initialVerifier == address(0)) {
            revert InvalidWallet();
        }

        admin = msg.sender;
        verifiers[initialVerifier] = true;

        emit VerifierUpdated(initialVerifier, true);
    }

    // =============================================================
    //                      ADMIN FUNCTIONS
    // =============================================================

    modifier onlyAdmin() {
        if (msg.sender != admin) revert UnauthorizedAdmin();
        _;
    }

    function transferAdmin(address newAdmin) external onlyAdmin {
        if (newAdmin == address(0)) revert InvalidWallet();

        address previousAdmin = admin;
        admin = newAdmin;

        emit AdminTransferred(previousAdmin, newAdmin);
    }

    function setVerifier(address verifier, bool authorized) external onlyAdmin {
        if (verifier == address(0)) revert InvalidWallet();

        verifiers[verifier] = authorized;

        emit VerifierUpdated(verifier, authorized);
    }

    // =============================================================
    //                    CURATOR REGISTRATION
    // =============================================================

    function registerCurator() external returns (bytes32 curatorId) {
        if (walletToCuratorId[msg.sender] != bytes32(0)) {
            revert CuratorAlreadyRegistered();
        }

        uint256 curatorNumber = nextCuratorNumber++;

        curatorId = keccak256(abi.encode(block.chainid, address(this), curatorNumber));

        // Defensive collision/zero-value check.
        if (curatorId == bytes32(0) || curators[curatorId].registered) {
            revert CuratorAlreadyRegistered();
        }

        curators[curatorId] = Curator({
            registered: true,
            verified: false,
            // Safe: Unix timestamps are far below the uint64 maximum.
            // forge-lint: disable-next-line(unsafe-typecast)
            registeredAt: uint64(block.timestamp),
            walletCount: 1
        });

        walletToCuratorId[msg.sender] = curatorId;
        walletAuthorizationVersion[msg.sender]++;

        emit CuratorRegistered(curatorId, msg.sender);
        emit WalletAuthorized(curatorId, msg.sender);
    }

    // =============================================================
    //                    IDENTITY VERIFICATION
    // =============================================================

    function verifyCurator(bytes32 curatorId) external {
        if (!verifiers[msg.sender]) revert UnauthorizedVerifier();

        Curator storage curator = curators[curatorId];

        if (!curator.registered) revert CuratorNotFound();
        if (curator.verified) revert CuratorAlreadyVerified();

        curator.verified = true;

        emit CuratorVerified(curatorId, msg.sender);
    }

    // =============================================================
    //                    WALLET AUTHORIZATION
    // =============================================================

    /// @notice Request association; the target must call acceptWalletAuthorization.
    function authorizeWallet(address wallet) external {
        if (wallet == address(0)) revert InvalidWallet();

        bytes32 curatorId = walletToCuratorId[msg.sender];

        if (curatorId == bytes32(0)) {
            revert UnauthorizedCuratorWallet();
        }

        if (walletToCuratorId[wallet] != bytes32(0)) {
            revert WalletAlreadyAuthorized();
        }

        pendingWalletAuthorizations[wallet][curatorId] = WalletAuthorizationRequest({
            requester: msg.sender, requesterVersion: walletAuthorizationVersion[msg.sender]
        });

        emit WalletAuthorizationRequested(curatorId, wallet, msg.sender);
    }

    /// @notice Accept an invitation as the target wallet. No active membership
    /// is created by authorizeWallet alone; registration remains independent.
    function acceptWalletAuthorization(bytes32 curatorId) external {
        if (walletToCuratorId[msg.sender] != bytes32(0)) revert WalletAlreadyAuthorized();

        WalletAuthorizationRequest memory request = pendingWalletAuthorizations[msg.sender][curatorId];
        if (
            request.requester == address(0) || !curators[curatorId].registered
                || walletToCuratorId[request.requester] != curatorId
                || walletAuthorizationVersion[request.requester] != request.requesterVersion
        ) revert InvalidWalletAuthorization();

        delete pendingWalletAuthorizations[msg.sender][curatorId];
        walletToCuratorId[msg.sender] = curatorId;
        walletAuthorizationVersion[msg.sender]++;
        curators[curatorId].walletCount++;

        emit WalletAuthorized(curatorId, msg.sender);
    }

    /// @notice Any current curator member may withdraw that curator's invitation.
    function cancelWalletAuthorization(address wallet) external {
        bytes32 curatorId = walletToCuratorId[msg.sender];
        if (curatorId == bytes32(0)) revert UnauthorizedCuratorWallet();
        if (pendingWalletAuthorizations[wallet][curatorId].requester == address(0)) {
            revert InvalidWalletAuthorization();
        }
        delete pendingWalletAuthorizations[wallet][curatorId];
        emit WalletAuthorizationCancelled(curatorId, wallet);
    }

    function revokeWallet(address wallet) external {
        bytes32 curatorId = walletToCuratorId[msg.sender];

        if (curatorId == bytes32(0)) {
            revert UnauthorizedCuratorWallet();
        }

        if (walletToCuratorId[wallet] != curatorId) {
            revert WalletNotAuthorized();
        }

        delete walletToCuratorId[wallet];
        walletAuthorizationVersion[wallet]++;

        Curator storage curator = curators[curatorId];
        curator.walletCount--;

        emit WalletRevoked(curatorId, wallet);
    }

    // =============================================================
    //                    POSITION IDENTIFICATION
    // =============================================================

    function computePositionKey(address positionManager, uint256 tokenId) public view returns (bytes32) {
        return keccak256(abi.encode(block.chainid, positionManager, tokenId));
    }

    // =============================================================
    //                    POSITION ENROLLMENT
    // =============================================================

    function enrollPosition(address positionManager, uint256 tokenId, bytes32 curatorId) external {
        if (positionManager == address(0)) {
            revert InvalidPositionManager();
        }

        Curator storage curator = curators[curatorId];

        if (!curator.registered) revert CuratorNotFound();
        if (!curator.verified) revert CuratorNotVerified();

        address currentOwner = address(0);

        try IERC721Owner(positionManager).ownerOf(tokenId) returns (address owner) {
            currentOwner = owner;
        } catch {
            revert InvalidPositionOwner();
        }

        if (currentOwner != msg.sender) {
            revert UnauthorizedPositionOwner();
        }

        bytes32 positionKey = computePositionKey(positionManager, tokenId);

        Enrollment storage enrollment = enrollments[positionKey];

        // An active enrollment belonging to the current owner must first
        // be explicitly removed. A new NFT owner may replace a stale one.
        if (enrollment.active && enrollment.enrolledOwner == currentOwner) {
            revert PositionAlreadyEnrolled();
        }

        if (enrollment.version == type(uint64).max) {
            revert InvalidEnrollmentVersion();
        }

        enrollment.version++;

        enrollment.curatorId = curatorId;
        enrollment.enrolledOwner = currentOwner;
        enrollment.active = true;

        emit PositionEnrolled(positionKey, curatorId, currentOwner, enrollment.version);
    }

    function unenrollPosition(address positionManager, uint256 tokenId) external {
        if (positionManager == address(0)) {
            revert InvalidPositionManager();
        }

        address currentOwner = address(0);

        try IERC721Owner(positionManager).ownerOf(tokenId) returns (address owner) {
            currentOwner = owner;
        } catch {
            revert InvalidPositionOwner();
        }

        if (currentOwner != msg.sender) {
            revert UnauthorizedPositionOwner();
        }

        bytes32 positionKey = computePositionKey(positionManager, tokenId);

        Enrollment storage enrollment = enrollments[positionKey];

        if (!enrollment.active) revert PositionNotEnrolled();

        if (enrollment.version == type(uint64).max) {
            revert InvalidEnrollmentVersion();
        }

        bytes32 previousCuratorId = enrollment.curatorId;

        enrollment.version++;
        enrollment.active = false;
        enrollment.curatorId = bytes32(0);
        enrollment.enrolledOwner = address(0);

        emit PositionUnenrolled(positionKey, previousCuratorId, enrollment.version);
    }

    // =============================================================
    //                    READ-ONLY FUNCTIONS
    // =============================================================

    function isAuthorizedWallet(address wallet, bytes32 curatorId) external view returns (bool) {
        return walletToCuratorId[wallet] == curatorId && curators[curatorId].registered;
    }

    function getCurator(bytes32 curatorId) external view returns (Curator memory) {
        return curators[curatorId];
    }

    function getEnrollment(bytes32 positionKey) external view returns (Enrollment memory) {
        return enrollments[positionKey];
    }
}

/// @notice Minimal ERC-721 ownership interface.
/// @dev Avoids introducing an additional dependency for the registry.
interface IERC721Owner {
    function ownerOf(uint256 tokenId) external view returns (address);
}
