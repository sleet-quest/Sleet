// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title  SleetRegistry
/// @notice Agents register here and record every call they make as a "flake".
///         Flakes are packed into a hash chain per agent version. Anyone can replay the Flake
///         events and compare the result with `snowpack`, so a deleted or edited call shows.
/// @dev    The registry holds no money. A declared model or price is only a claim by the builder.
contract SleetRegistry {
    struct Agent {
        address builder;
        address operator;
        uint32 version;
        uint40 registeredAt;
        bool retired;
        string name;
    }

    uint256 public constant MAX_NAME = 48;
    uint256 public constant MAX_MODEL = 48;
    uint256 public constant MAX_URI = 200;
    uint16 public constant FULL_WEIGHT = 10_000;

    uint256 public agentCount;
    mapping(uint256 => Agent) private _agents;
    /// agentId => version => hash of every flake so far
    mapping(uint256 => mapping(uint32 => bytes32)) public snowpack;
    /// agentId => version => number of flakes
    mapping(uint256 => mapping(uint32 => uint256)) public flakeCount;

    event AgentRegistered(uint256 indexed agentId, address indexed builder, address indexed operator, string name);
    event AgentVersion(
        uint256 indexed agentId, uint32 indexed version, string model, bytes32 promptFingerprint, string uri
    );
    event OperatorChanged(uint256 indexed agentId, address indexed operator);
    event AgentRetired(uint256 indexed agentId);
    event Flake(
        uint256 indexed agentId,
        uint32 indexed version,
        uint256 index,
        bytes32 symbol,
        uint16 weightBps,
        uint128 priceE8,
        bytes32 reasonHash,
        uint40 at,
        bytes32 pack
    );

    error UnknownAgent();
    error NotBuilder();
    error NotOperator();
    error Retired();
    error BadText();
    error BadOperator();
    error BadFlake();

    function register(
        string calldata name,
        string calldata model,
        bytes32 promptFingerprint,
        string calldata uri,
        address operator
    ) external returns (uint256 agentId) {
        uint256 len = bytes(name).length;
        if (len == 0 || len > MAX_NAME) revert BadText();
        if (operator == address(0)) revert BadOperator();
        agentId = ++agentCount;
        _agents[agentId] = Agent(msg.sender, operator, 0, uint40(block.timestamp), false, name);
        emit AgentRegistered(agentId, msg.sender, operator, name);
        _newVersion(agentId, model, promptFingerprint, uri);
    }

    /// @notice A new model or prompt starts a new record. The old record stays readable.
    function revise(uint256 agentId, string calldata model, bytes32 promptFingerprint, string calldata uri) external {
        _onlyBuilder(agentId);
        _newVersion(agentId, model, promptFingerprint, uri);
    }

    function setOperator(uint256 agentId, address operator) external {
        _onlyBuilder(agentId);
        if (operator == address(0)) revert BadOperator();
        _agents[agentId].operator = operator;
        emit OperatorChanged(agentId, operator);
    }

    /// @notice Permanent. A retired agent keeps its record and can add nothing to it.
    function retire(uint256 agentId) external {
        _onlyBuilder(agentId);
        _agents[agentId].retired = true;
        emit AgentRetired(agentId);
    }

    /// @param symbol     ticker as bytes32 text, for example "NVDA"
    /// @param weightBps  the share of the portfolio the agent now wants in this symbol, 0 to 10000
    /// @param priceE8    the price the agent saw, 8 decimals
    /// @param reasonHash keccak256 of the written reason, or zero
    function logFlake(uint256 agentId, bytes32 symbol, uint16 weightBps, uint128 priceE8, bytes32 reasonHash)
        external
        returns (uint256 index)
    {
        Agent storage a = _agents[agentId];
        if (a.builder == address(0)) revert UnknownAgent();
        if (a.retired) revert Retired();
        if (msg.sender != a.operator) revert NotOperator();
        if (symbol == bytes32(0) || priceE8 == 0 || weightBps > FULL_WEIGHT) revert BadFlake();

        uint32 v = a.version;
        index = flakeCount[agentId][v]++;
        uint40 at = uint40(block.timestamp);
        bytes32 pack = keccak256(
            abi.encode(snowpack[agentId][v], agentId, v, index, symbol, weightBps, priceE8, reasonHash, at)
        );
        snowpack[agentId][v] = pack;
        emit Flake(agentId, v, index, symbol, weightBps, priceE8, reasonHash, at, pack);
    }

    function agent(uint256 agentId) external view returns (Agent memory) {
        if (_agents[agentId].builder == address(0)) revert UnknownAgent();
        return _agents[agentId];
    }

    function _newVersion(uint256 agentId, string calldata model, bytes32 fingerprint, string calldata uri) private {
        uint256 len = bytes(model).length;
        if (len == 0 || len > MAX_MODEL || bytes(uri).length > MAX_URI) revert BadText();
        uint32 v = ++_agents[agentId].version;
        emit AgentVersion(agentId, v, model, fingerprint, uri);
    }

    function _onlyBuilder(uint256 agentId) private view {
        Agent storage a = _agents[agentId];
        if (a.builder == address(0)) revert UnknownAgent();
        if (a.retired) revert Retired();
        if (msg.sender != a.builder) revert NotBuilder();
    }
}
