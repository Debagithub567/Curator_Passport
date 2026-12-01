
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

// ------------------------------------------------------------
// Uniswap v4 test infrastructure — use the nested v4-core copy
// ------------------------------------------------------------

import {
    Deployers
} from "../lib/v4-periphery/lib/v4-core/test/utils/Deployers.sol";

import {
    PoolModifyLiquidityTest
} from "../lib/v4-periphery/lib/v4-core/src/test/PoolModifyLiquidityTest.sol";

import {
    HookMiner
} from "../lib/v4-periphery/test/shared/HookMiner.sol";

// ------------------------------------------------------------
// Uniswap v4 types — resolved through the nested v4-core copy
// ------------------------------------------------------------

import {
    IPoolManager
} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";

import {
    IHooks
} from "@uniswap/v4-core/src/interfaces/IHooks.sol";

import {
    Currency
} from "@uniswap/v4-core/src/types/Currency.sol";

import {
    PoolKey
} from "@uniswap/v4-core/src/types/PoolKey.sol";

import {
    ModifyLiquidityParams
} from "@uniswap/v4-core/src/types/PoolOperation.sol";

import {
    BalanceDelta
} from "@uniswap/v4-core/src/types/BalanceDelta.sol";

// Use the same forge-std copy inherited through Deployers.
import {
    Vm
} from "../lib/v4-periphery/lib/v4-core/lib/forge-std/src/Vm.sol";

// ------------------------------------------------------------
// Project contracts
// ------------------------------------------------------------

import {CuratorPassport} from "../src/CuratorPassport.sol";
import {CuratorPassportHook} from "../src/CuratorPassportHook.sol";

// ------------------------------------------------------------
// Minimal ERC20 interface
// ------------------------------------------------------------

interface ITestERC20 {
    function transfer(address to, uint256 amount) external returns (bool);

    function approve(address spender, uint256 amount) external returns (bool);
}

// ------------------------------------------------------------
// Test-only PositionManager adapter
// ------------------------------------------------------------

/**
 * @notice Adapter that reuses Uniswap's actual liquidity execution.
 * @dev Exposes the two methods required by CuratorPassportHook:
 *      ownerOf() and msgSender().
 *
 *      The adapter is the immediate PoolManager caller.
 *      activeSender preserves the original external operator.
 */
contract MockPositionManagerAdapter is PoolModifyLiquidityTest {
    mapping(uint256 => address) private positionOwners;

    address private activeSender;

    constructor(IPoolManager manager_)
        PoolModifyLiquidityTest(manager_)
    {}

    function setPositionOwner(
        uint256 tokenId,
        address owner
    ) external {
        require(owner != address(0), "Zero owner");
        positionOwners[tokenId] = owner;
    }

    function ownerOf(
        uint256 tokenId
    ) external view returns (address) {
        address owner = positionOwners[tokenId];

        require(owner != address(0), "Unknown position");

        return owner;
    }

    function msgSender() external view returns (address) {
        return activeSender;
    }

    /**
     * @notice Executes a real PoolManager liquidity modification.
     * @dev The inherited router implementation performs the actual
     *      unlock, liquidity modification and settlement.
     */
    function executeLiquidityChange(
        PoolKey memory key,
        ModifyLiquidityParams memory params,
        bytes memory hookData
    ) external returns (BalanceDelta delta) {
        require(activeSender == address(0), "Execution already active");

        activeSender = msg.sender;

        delta = modifyLiquidity(
            key,
            params,
            hookData,
            false,
            false
        );

        activeSender = address(0);
    }
}

// ------------------------------------------------------------
// Hook tests
// ------------------------------------------------------------

contract CuratorPassportHookTest is Deployers {
    // --------------------------------------------------------
    // Test actors
    // --------------------------------------------------------

    address internal verifier;
    address internal curatorWallet;
    address internal unauthorizedWallet;

    // --------------------------------------------------------
    // Project contracts
    // --------------------------------------------------------

    CuratorPassport internal passport;
    CuratorPassportHook internal hook;
    MockPositionManagerAdapter internal positionManager;

    // --------------------------------------------------------
    // Curator and position details
    // --------------------------------------------------------

    bytes32 internal curatorId;

    uint256 internal constant TOKEN_ID = 1;

    // --------------------------------------------------------
    // Pool details
    // --------------------------------------------------------

    PoolKey internal poolKey;

    // --------------------------------------------------------
    // Liquidity parameters
    // --------------------------------------------------------

    int24 internal constant TICK_LOWER = -120;
    int24 internal constant TICK_UPPER = 120;

    int256 internal constant LIQUIDITY = 1e18;

    // --------------------------------------------------------
    // Activity event definition
    // --------------------------------------------------------

    enum ActivityType {
        LiquidityAdded,
        LiquidityRemoved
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

    bytes32 internal constant ACTIVITY_TOPIC = keccak256(
        "CuratorLiquidityActivity(bytes32,bytes32,uint256,address,uint8,int256,int24,int24,uint64)"
    );

    // --------------------------------------------------------
    // Test setup
    // --------------------------------------------------------

    function setUp() public {
        verifier = makeAddr("verifier");
        curatorWallet = makeAddr("curator");
        unauthorizedWallet = makeAddr("unauthorized");

        // 1. Deploy the real Uniswap PoolManager and test routers.
        deployFreshManagerAndRouters();

        // 2. Deploy two mock ERC20 currencies.
        (currency0, currency1) = deployMintAndApprove2Currencies();

        // 3. Deploy the Passport.
        passport = new CuratorPassport(verifier);

        // 4. Deploy the test PositionManager adapter.
        positionManager = new MockPositionManagerAdapter(manager);

        // 5. Mine a CREATE2 address with the Hook permission bits.
        bytes memory constructorArgs = abi.encode(
            manager,
            address(passport),
            address(positionManager)
        );

        (address predictedAddress, bytes32 salt) = HookMiner.find(
            address(this),
            uint160(0x0F00),
            type(CuratorPassportHook).creationCode,
            constructorArgs
        );

        // 6. Deploy the Hook at the mined address.
        hook = new CuratorPassportHook{salt: salt}(
            manager,
            address(passport),
            address(positionManager)
        );

        assertEq(
            address(hook),
            predictedAddress,
            "Hook address mismatch"
        );

        // 7. Initialize a pool using this Hook.
        poolKey = PoolKey({
            currency0: currency0,
            currency1: currency1,
            fee: 3000,
            tickSpacing: 60,
            hooks: IHooks(address(hook))
        });

        manager.initialize(
            poolKey,
            uint160(1) << 96
        );

        // 8. Register and verify the curator.
        vm.prank(curatorWallet);
        curatorId = passport.registerCurator();

        vm.prank(verifier);
        passport.verifyCurator(curatorId);

        // 9. Fund both test operators and authorize settlement.
        _fundAndApprove(curatorWallet);
        _fundAndApprove(unauthorizedWallet);
    }

    // --------------------------------------------------------
    // TEST 1 — Authorized liquidity addition
    // --------------------------------------------------------

    function test_AuthorizedCuratorLiquidityAdditionEmitsActivity()
        public
    {
        _enrollPosition();

        bytes32 positionKey = passport.computePositionKey(
            address(positionManager),
            TOKEN_ID
        );

        vm.expectEmit(
            true,
            true,
            true,
            true,
            address(hook)
        );

        emit CuratorLiquidityActivity(
            curatorId,
            positionKey,
            TOKEN_ID,
            curatorWallet,
            ActivityType.LiquidityAdded,
            LIQUIDITY,
            TICK_LOWER,
            TICK_UPPER,
            1
        );

        vm.prank(curatorWallet);

        positionManager.executeLiquidityChange(
            poolKey,
            _liquidityParams(LIQUIDITY),
            bytes("")
        );
    }

    // --------------------------------------------------------
    // TEST 2 — Unauthorized wallet
    // --------------------------------------------------------

    function test_UnauthorizedWalletDoesNotEmitCuratorActivity()
        public
    {
        _enrollPosition();

        vm.recordLogs();

        vm.prank(unauthorizedWallet);

        positionManager.executeLiquidityChange(
            poolKey,
            _liquidityParams(LIQUIDITY),
            bytes("")
        );

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(
            _countActivityEvents(logs),
            0,
            "Unauthorized wallet was attributed"
        );
    }

    // --------------------------------------------------------
    // TEST 3 — Position without Passport enrollment
    // --------------------------------------------------------

    function test_UnenrolledPositionDoesNotEmitCuratorActivity()
        public
    {
        // The adapter knows the position owner.
        // Passport has no enrollment for this position.
        positionManager.setPositionOwner(
            TOKEN_ID,
            address(this)
        );

        vm.recordLogs();

        vm.prank(curatorWallet);

        positionManager.executeLiquidityChange(
            poolKey,
            _liquidityParams(LIQUIDITY),
            bytes("")
        );

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(
            _countActivityEvents(logs),
            0,
            "Unenrolled position was attributed"
        );
    }

    // --------------------------------------------------------
    // TEST 4 — Authorized liquidity removal
    // --------------------------------------------------------

    function test_AuthorizedCuratorLiquidityRemovalEmitsActivity()
        public
    {
        _enrollPosition();

        // Add liquidity first so the position exists.
        vm.prank(curatorWallet);

        positionManager.executeLiquidityChange(
            poolKey,
            _liquidityParams(LIQUIDITY),
            bytes("")
        );

        bytes32 positionKey = passport.computePositionKey(
            address(positionManager),
            TOKEN_ID
        );

        // Record only the removal operation.
        vm.recordLogs();

        vm.prank(curatorWallet);

        positionManager.executeLiquidityChange(
            poolKey,
            _liquidityParams(-LIQUIDITY),
            bytes("")
        );

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(
            _countActivityEvents(logs),
            1,
            "Expected one removal activity event"
        );

        bool foundCorrectRemoval;

        for (uint256 i = 0; i < logs.length; i++) {
            if (
                logs[i].emitter != address(hook) ||
                logs[i].topics.length == 0 ||
                logs[i].topics[0] != ACTIVITY_TOPIC
            ) {
                continue;
            }

            // Indexed fields are stored directly in topics.
            assertEq(
                logs[i].topics[1],
                curatorId,
                "Unexpected curator ID"
            );

            assertEq(
                logs[i].topics[2],
                positionKey,
                "Unexpected position key"
            );

            assertEq(
                uint256(logs[i].topics[3]),
                TOKEN_ID,
                "Unexpected token ID"
            );

            (
                address operator,
                uint8 activityType,
                int256 liquidityDelta,
                int24 tickLower,
                int24 tickUpper,
                uint64 enrollmentVersion
            ) = abi.decode(
                logs[i].data,
                (
                    address,
                    uint8,
                    int256,
                    int24,
                    int24,
                    uint64
                )
            );

            assertEq(
                operator,
                curatorWallet,
                "Unexpected operator"
            );

            assertEq(
                activityType,
                uint8(ActivityType.LiquidityRemoved),
                "Wrong activity type"
            );

            assertEq(
                liquidityDelta,
                -LIQUIDITY,
                "Wrong liquidity delta"
            );

            assertEq(tickLower, TICK_LOWER);
            assertEq(tickUpper, TICK_UPPER);

            assertEq(
                enrollmentVersion,
                1,
                "Wrong enrollment version"
            );

            foundCorrectRemoval = true;
        }

        assertTrue(
            foundCorrectRemoval,
            "Correct removal event not found"
        );
    }

    // --------------------------------------------------------
    // TEST 5 — Zero liquidity delta
    // --------------------------------------------------------

    function test_ZeroLiquidityDeltaDoesNotEmitActivity()
        public
    {
        _enrollPosition();

        // First create the position. A zero-delta modification
        // cannot be performed against a position that does not exist.
        vm.prank(curatorWallet);

        positionManager.executeLiquidityChange(
            poolKey,
            _liquidityParams(LIQUIDITY),
            bytes("")
        );

        // Now test zero delta against the existing position.
        vm.recordLogs();

        vm.prank(curatorWallet);

        positionManager.executeLiquidityChange(
            poolKey,
            _liquidityParams(0),
            bytes("")
        );

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(
            _countActivityEvents(logs),
            0,
            "Zero liquidity delta should not be attributed"
        );
    }

    // --------------------------------------------------------
    // Helpers
    // --------------------------------------------------------

    function _enrollPosition() internal {
        // The LP owns the test position.
        positionManager.setPositionOwner(
            TOKEN_ID,
            address(this)
        );

        // The LP enrolls the position under the verified curator.
        passport.enrollPosition(
            address(positionManager),
            TOKEN_ID,
            curatorId
        );
    }

    function _fundAndApprove(address wallet) internal {
        uint256 amount = 1e24;

        address token0 = Currency.unwrap(currency0);
        address token1 = Currency.unwrap(currency1);

        require(
            ITestERC20(token0).transfer(wallet, amount),
            "Token0 transfer failed"
        );

        require(
            ITestERC20(token1).transfer(wallet, amount),
            "Token1 transfer failed"
        );

        vm.startPrank(wallet);

        // The adapter performs transferFrom() during settlement.
        // Therefore, the adapter — not PoolManager — must be approved.
        ITestERC20(token0).approve(
            address(positionManager),
            type(uint256).max
        );

        ITestERC20(token1).approve(
            address(positionManager),
            type(uint256).max
        );

        vm.stopPrank();
    }

    function _liquidityParams(
        int256 liquidityDelta
    ) internal pure returns (ModifyLiquidityParams memory) {
        return ModifyLiquidityParams({
            tickLower: TICK_LOWER,
            tickUpper: TICK_UPPER,
            liquidityDelta: liquidityDelta,
            salt: bytes32(TOKEN_ID)
        });
    }

    function _countActivityEvents(
        Vm.Log[] memory logs
    ) internal view returns (uint256 count) {
        for (uint256 i = 0; i < logs.length; i++) {
            if (
                logs[i].emitter == address(hook) &&
                logs[i].topics.length > 0 &&
                logs[i].topics[0] == ACTIVITY_TOPIC
            ) {
                count++;
            }
        }
    }
}
