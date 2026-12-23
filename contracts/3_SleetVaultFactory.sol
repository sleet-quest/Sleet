// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface ISleetClock {
    /// 0 = Thaw, 1 = Frost, 2 = DeepFreeze
    function phase() external view returns (uint8);
}

interface IERC20Min {
    function balanceOf(address who) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
}

/// @title  SleetVault
/// @notice One owner, many agents. The owner can always withdraw everything. An agent can only
///         spend inside the policy its owner signed, and that policy shrinks when New York shuts.
/// @dev    No admin, no upgrade, no fee. The owner is fixed for the life of the vault: if the
///         owner's wallet is lost, the funds are lost. Asset address(0) means native ETH.
contract SleetVault {
    struct Policy {
        uint128 perSpend; // most in one spend while the market is open
        uint128 perDay; // most in one UTC day while the market is open
        uint128 lifetime; // most in total, never scaled
        uint128 spentToday;
        uint128 spentTotal;
        uint40 expiry;
        uint32 day; // UTC day number that spentToday belongs to
        uint16 frostBps; // share of the limits that survives overnight
        uint16 deepBps; // share of the limits that survives weekends and holidays
        bool set;
    }

    enum Verdict {
        Ok,
        VaultFrozen,
        AgentFrozen,
        NoPolicy,
        Expired,
        RecipientNotAllowed,
        ZeroAmount,
        OverSpendLimit,
        OverDayLimit,
        OverLifetimeLimit,
        LowBalance
    }

    uint256 private constant BPS = 10_000;
    uint256 public constant MAX_TERM = 365 days;
    uint256 public constant MAX_BATCH = 50;

    address public immutable owner;
    ISleetClock public immutable clock;
    /// Normal deposits revert above this ETH balance. ETH forced in by selfdestruct can exceed it.
    uint256 public immutable ethCap;

    bool public frozen;
    uint256 private _lock = 1;

    /// Revoking an agent raises its epoch, which voids every policy and recipient at once.
    mapping(address => uint256) public epoch;
    mapping(address => bool) public agentFrozen;
    mapping(address => mapping(uint256 => mapping(address => Policy))) private _policy;
    mapping(address => mapping(uint256 => mapping(address => bool))) private _recipient;

    event Deposited(address indexed from, uint256 amount);
    event Withdrawn(address indexed asset, address indexed to, uint256 amount);
    event PolicySet(
        address indexed agent,
        address indexed asset,
        uint128 perSpend,
        uint128 perDay,
        uint128 lifetime,
        uint40 expiry,
        uint16 frostBps,
        uint16 deepBps
    );
    event RecipientSet(address indexed agent, address indexed recipient, bool allowed);
    event VaultFrozenSet(bool frozen);
    event AgentFrozenSet(address indexed agent, bool frozen);
    event AgentRevoked(address indexed agent, uint256 newEpoch);
    event Spent(
        address indexed agent, address indexed asset, address indexed to, uint256 amount, uint8 phase, bytes32 memo
    );

    error NotOwner();
    error Reentered();
    error BadAddress();
    error BadPolicy();
    error BadBatch();
    error OverCap();
    error Refused(Verdict verdict);
    error TransferFailed();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier nonReentrant() {
        if (_lock != 1) revert Reentered();
        _lock = 2;
        _;
        _lock = 1;
    }

    constructor(address owner_, address clock_, uint256 ethCap_) {
        if (owner_ == address(0) || clock_.code.length == 0) revert BadAddress();
        owner = owner_;
        clock = ISleetClock(clock_);
        ethCap = ethCap_;
    }

    receive() external payable {
        if (address(this).balance > ethCap) revert OverCap();
        emit Deposited(msg.sender, msg.value);
    }

    // ---------------------------------------------------------------- owner

    /// @notice Works at any time, frozen or not, market open or shut.
    function withdraw(address asset, address to, uint256 amount) external onlyOwner nonReentrant {
        if (to == address(0) || to == address(this)) revert BadAddress();
        _send(asset, to, amount);
        emit Withdrawn(asset, to, amount);
    }

    /// @notice Create or replace the limits for one agent and one asset.
    ///         Amounts already spent keep counting against the new limits.
    function setPolicy(
        address agent,
        address asset,
        uint128 perSpend,
        uint128 perDay,
        uint128 lifetime,
        uint40 expiry,
        uint16 frostBps,
        uint16 deepBps
    ) external onlyOwner {
        if (agent == address(0) || agent == owner || agent == address(this)) revert BadAddress();
        if (asset != address(0) && asset.code.length == 0) revert BadAddress();
        if (perSpend == 0 || perSpend > perDay || perDay > lifetime) revert BadPolicy();
        if (expiry <= block.timestamp || expiry > block.timestamp + MAX_TERM) revert BadPolicy();
        if (frostBps > BPS || deepBps > frostBps) revert BadPolicy();

        Policy storage p = _policy[agent][epoch[agent]][asset];
        p.perSpend = perSpend;
        p.perDay = perDay;
        p.lifetime = lifetime;
        p.expiry = expiry;
        p.frostBps = frostBps;
        p.deepBps = deepBps;
        p.set = true;
        emit PolicySet(agent, asset, perSpend, perDay, lifetime, expiry, frostBps, deepBps);
    }

    function setRecipients(address agent, address[] calldata list, bool allowed) external onlyOwner {
        if (list.length == 0 || list.length > MAX_BATCH) revert BadBatch();
        uint256 e = epoch[agent];
        for (uint256 i = 0; i < list.length; ++i) {
            address r = list[i];
            if (r == address(0) || r == address(this)) revert BadAddress();
            _recipient[agent][e][r] = allowed;
            emit RecipientSet(agent, r, allowed);
        }
    }

    function setFrozen(bool on) external onlyOwner {
        frozen = on;
        emit VaultFrozenSet(on);
    }

    function setAgentFrozen(address agent, bool on) external onlyOwner {
        agentFrozen[agent] = on;
        emit AgentFrozenSet(agent, on);
    }

    /// @notice Voids every policy and every recipient this agent has.
    function revokeAgent(address agent) external onlyOwner {
        uint256 e = ++epoch[agent];
        emit AgentRevoked(agent, e);
    }

    // ---------------------------------------------------------------- agent

    /// @param memo any reference the agent wants on record, for example a flake hash
    function spend(address asset, address to, uint256 amount, bytes32 memo) external nonReentrant {
        uint8 ph = clock.phase();
        Verdict v = _check(msg.sender, asset, to, amount, ph);
        if (v != Verdict.Ok) revert Refused(v);

        Policy storage p = _policy[msg.sender][epoch[msg.sender]][asset];
        uint32 today = uint32(block.timestamp / 1 days);
        // _check proved amount fits inside uint128 limits
        if (p.day != today) {
            p.day = today;
            p.spentToday = uint128(amount);
        } else {
            p.spentToday += uint128(amount);
        }
        p.spentTotal += uint128(amount);

        emit Spent(msg.sender, asset, to, amount, ph, memo);
        _send(asset, to, amount);
    }

    // ---------------------------------------------------------------- views

    /// @notice Ask before spending. The website and the CLI use this for a plain answer.
    function check(address agent, address asset, address to, uint256 amount) external view returns (Verdict) {
        return _check(agent, asset, to, amount, clock.phase());
    }

    function policyOf(address agent, address asset) external view returns (Policy memory) {
        return _policy[agent][epoch[agent]][asset];
    }

    function isRecipient(address agent, address to) external view returns (bool) {
        return _recipient[agent][epoch[agent]][to];
    }

    /// @notice The most this agent could spend in one transaction right now, and the phase.
    function available(address agent, address asset) external view returns (uint256 amount, uint8 ph) {
        ph = clock.phase();
        Policy memory p = _policy[agent][epoch[agent]][asset];
        if (frozen || agentFrozen[agent] || !p.set || block.timestamp >= p.expiry) return (0, ph);
        uint256 bps = _bps(p, ph);
        uint256 spentToday = p.day == uint32(block.timestamp / 1 days) ? p.spentToday : 0;
        amount = _min((uint256(p.perSpend) * bps) / BPS, _left((uint256(p.perDay) * bps) / BPS, spentToday));
        amount = _min(amount, _left(p.lifetime, p.spentTotal));
        amount = _min(amount, _balance(asset));
    }

    // ---------------------------------------------------------------- internal

    function _check(address agent, address asset, address to, uint256 amount, uint8 ph)
        private
        view
        returns (Verdict)
    {
        if (frozen) return Verdict.VaultFrozen;
        if (agentFrozen[agent]) return Verdict.AgentFrozen;
        Policy memory p = _policy[agent][epoch[agent]][asset];
        if (!p.set) return Verdict.NoPolicy;
        if (block.timestamp >= p.expiry) return Verdict.Expired;
        if (!_recipient[agent][epoch[agent]][to]) return Verdict.RecipientNotAllowed;
        if (amount == 0) return Verdict.ZeroAmount;
        uint256 bps = _bps(p, ph);
        if (amount > (uint256(p.perSpend) * bps) / BPS) return Verdict.OverSpendLimit;
        uint256 spentToday = p.day == uint32(block.timestamp / 1 days) ? p.spentToday : 0;
        if (spentToday + amount > (uint256(p.perDay) * bps) / BPS) return Verdict.OverDayLimit;
        if (uint256(p.spentTotal) + amount > p.lifetime) return Verdict.OverLifetimeLimit;
        if (amount > _balance(asset)) return Verdict.LowBalance;
        return Verdict.Ok;
    }

    function _bps(Policy memory p, uint8 ph) private pure returns (uint256) {
        if (ph == 0) return BPS;
        if (ph == 1) return p.frostBps;
        return p.deepBps;
    }

    function _balance(address asset) private view returns (uint256) {
        return asset == address(0) ? address(this).balance : IERC20Min(asset).balanceOf(address(this));
    }

    function _send(address asset, address to, uint256 amount) private {
        if (asset == address(0)) {
            (bool sent,) = to.call{value: amount}("");
            if (!sent) revert TransferFailed();
        } else {
            if (asset.code.length == 0) revert BadAddress();
            // accepts tokens that return nothing as well as tokens that return a bool
            (bool ok, bytes memory data) = asset.call(abi.encodeCall(IERC20Min.transfer, (to, amount)));
            if (!ok || (data.length != 0 && !abi.decode(data, (bool)))) revert TransferFailed();
        }
    }

    function _left(uint256 limit, uint256 used) private pure returns (uint256) {
        return limit > used ? limit - used : 0;
    }

    function _min(uint256 a, uint256 b) private pure returns (uint256) {
        return a < b ? a : b;
    }
}

/// @title  SleetVaultFactory
/// @notice Anyone can create a vault they own. The factory keeps no power over it afterwards.
contract SleetVaultFactory {
    uint256 public constant MAX_VAULTS = 10;

    address public immutable clock;
    uint256 public immutable ethCap;

    mapping(address => address[]) private _vaults;
    mapping(address => bool) public isVault;
    uint256 public vaultCount;

    event VaultCreated(address indexed owner, address indexed vault, uint256 number);

    error BadClock();
    error TooMany();

    /// @param clock_  the deployed SleetClock
    /// @param ethCap_ the most ETH, in wei, a vault accepts through normal deposits
    constructor(address clock_, uint256 ethCap_) {
        if (clock_.code.length == 0 || ethCap_ == 0) revert BadClock();
        ISleetClock(clock_).phase(); // reverts here if the wrong address was pasted
        clock = clock_;
        ethCap = ethCap_;
    }

    function createVault() external returns (address vault) {
        address[] storage list = _vaults[msg.sender];
        if (list.length >= MAX_VAULTS) revert TooMany();
        vault = address(new SleetVault(msg.sender, clock, ethCap));
        list.push(vault);
        isVault[vault] = true;
        emit VaultCreated(msg.sender, vault, ++vaultCount);
    }

    function vaultsOf(address owner) external view returns (address[] memory) {
        return _vaults[owner];
    }
}
