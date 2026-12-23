// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title  SleetClock
/// @notice Holds the New York regular trading sessions and tells everyone how cold it is.
///         Thaw       = the exchange is open
///         Frost      = a short overnight gap between two sessions (24 hours or less)
///         DeepFreeze = weekend, holiday, or any time the calendar does not cover
/// @dev    Sessions are append-only. The owner can add later sessions and can never rewrite one.
///         An empty or finished calendar always reads DeepFreeze, so a forgotten update fails cold.
contract SleetClock {
    enum Phase {
        Thaw,
        Frost,
        DeepFreeze
    }

    struct Session {
        uint40 open;
        uint40 close;
    }

    uint256 public constant MAX_SESSION = 24 hours;
    uint256 public constant SHORT_GAP = 24 hours;

    address public owner;
    address public pendingOwner;
    Session[] private _sessions;

    event SessionsAdded(uint256 firstIndex, uint256 count, uint40 lastClose);
    event OwnershipOffered(address indexed from, address indexed to);
    event OwnershipTaken(address indexed from, address indexed to);

    error NotOwner();
    error NotPendingOwner();
    error BadLength();
    error BadSession(uint256 index);

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor() {
        owner = msg.sender;
        emit OwnershipTaken(address(0), msg.sender);
    }

    /// @notice Append sessions in time order. Both arrays are unix seconds.
    function addSessions(uint40[] calldata opens, uint40[] calldata closes) external onlyOwner {
        uint256 n = opens.length;
        if (n == 0 || n != closes.length) revert BadLength();
        uint256 first = _sessions.length;
        uint40 last = first == 0 ? 0 : _sessions[first - 1].close;
        for (uint256 i = 0; i < n; ++i) {
            uint40 o = opens[i];
            uint40 c = closes[i];
            if (o <= last || c <= o || uint256(c) - o > MAX_SESSION) revert BadSession(i);
            _sessions.push(Session(o, c));
            last = c;
        }
        emit SessionsAdded(first, n, last);
    }

    function offerOwnership(address to) external onlyOwner {
        pendingOwner = to;
        emit OwnershipOffered(msg.sender, to);
    }

    function takeOwnership() external {
        if (msg.sender != pendingOwner) revert NotPendingOwner();
        emit OwnershipTaken(owner, msg.sender);
        owner = msg.sender;
        pendingOwner = address(0);
    }

    function sessionCount() external view returns (uint256) {
        return _sessions.length;
    }

    function session(uint256 index) external view returns (uint40 open, uint40 close) {
        Session memory s = _sessions[index];
        return (s.open, s.close);
    }

    function phase() external view returns (Phase) {
        (Phase p,,) = phaseAt(block.timestamp);
        return p;
    }

    /// @return p          the phase at time t
    /// @return lastClose  the previous closing bell, or 0 when there is none
    /// @return nextBell   the closing bell while open, the next opening bell while shut, 0 when unknown
    function phaseAt(uint256 t) public view returns (Phase p, uint40 lastClose, uint40 nextBell) {
        uint256 lo = 0;
        uint256 hi = _sessions.length;
        // first session whose close is after t
        while (lo < hi) {
            uint256 mid = (lo + hi) / 2;
            if (_sessions[mid].close > t) hi = mid;
            else lo = mid + 1;
        }
        lastClose = lo == 0 ? 0 : _sessions[lo - 1].close;
        if (lo == _sessions.length) return (Phase.DeepFreeze, lastClose, 0);

        Session memory s = _sessions[lo];
        if (t >= s.open) return (Phase.Thaw, lastClose, s.close);
        if (lastClose != 0 && uint256(s.open) - lastClose <= SHORT_GAP) return (Phase.Frost, lastClose, s.open);
        return (Phase.DeepFreeze, lastClose, s.open);
    }
}
