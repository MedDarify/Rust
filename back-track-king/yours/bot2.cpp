#pragma GCC optimize("O3,inline")
#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <iostream>
#include <sstream>
#include <string>
#include <utility>
#include <vector>

using namespace std;

using Clock = chrono::steady_clock;

constexpr int STRIDE = 32;
constexpr int GRID = STRIDE * 22;
constexpr int MAX_TOWNS = 12;
constexpr int MAX_REGIONS = 64;
constexpr int MAX_PATH = 100;
constexpr int GAME_TURNS = 100;
constexpr int PAINT_PER_TURN = 3;
constexpr int INK_THRESHOLD = 4;
constexpr int16_t UNREACHED = 10000;
constexpr array<int, 4> DIRECTIONS = {-STRIDE, 1, STRIDE, -1};

constexpr int8_t INKED = -2;
constexpr int8_t FREE = -1;
constexpr int8_t NEUTRAL = 2;
constexpr int8_t TOWN = 3;

constexpr int FIRST_TURN_MS = 150;
constexpr int TURN_MS = 40;
constexpr int SEARCH_TURNS = 5;
constexpr int BUILD_OPTIONS = 6;
constexpr int DISRUPT_OPTIONS = 5;
constexpr int SCENARIOS = 12;
constexpr int FINALISTS = 5;
constexpr double SIM_JITTER = 0.1;
constexpr int SWITCH_MARGIN = 10;
constexpr double SEARCH_DISCOUNT = 0.98;
constexpr int FUTURE_STAGES = 2;
constexpr int MIXED_PLANS = 14;
constexpr int KEPT_PLANS = 45;
constexpr int FRAGILE_COST = 3;
constexpr double HORIZON = 20;
constexpr double LEAD_BONUS = 0.5;
constexpr double JITTER = 0.03;
constexpr double RIVAL_MIX = 0.6;
constexpr double RIVAL_POTENTIAL = 0.15;
constexpr double IDLE_TRACK_VALUE = 0.7;
constexpr double REGION_RISK = 0.1;
constexpr double INSTABILITY_RISK = 0.25;

struct Style {
    array<int, 3> terrain;
    int own;
    int rival;
    bool avoidFragile;
};

constexpr array<Style, 6> SHARED_STYLES = {{
    {{10, 20, 30}, 1, 1, false},
    {{10, 14, 18}, 8, 8, false},
    {{10, 26, 34}, 3, 3, false},
    {{10, 20, 30}, 1, 1, true},
    {{10, 14, 18}, 8, 8, true},
    {{10, 26, 34}, 3, 3, true},
}};

constexpr array<Style, 4> OWN_STYLES = {{
    {{10, 20, 30}, 1, 9, false},
    {{10, 16, 24}, 4, 14, false},
    {{10, 20, 30}, 1, 9, true},
    {{10, 16, 24}, 4, 14, true},
}};

struct Town {
    int cell = 0;
    vector<int> desired;
};

struct Source {
    int cell = 0;
    vector<int> targets;
};

struct Board {
    array<int8_t, GRID> owner;
    array<uint8_t, MAX_REGIONS> instability{};
    uint64_t inked = 0;
    int turn = 0;
    int lead = 0;
};

struct Links {
    array<array<int16_t, GRID>, MAX_TOWNS> distance;
    array<array<int16_t, MAX_TOWNS>, MAX_TOWNS> balance;
    array<array<uint64_t, MAX_TOWNS>, MAX_TOWNS> crossed;
    array<int, MAX_TOWNS> subtotal;
    uint64_t used = 0;
    int total = 0;
};

struct Move {
    array<int16_t, PAINT_PER_TURN> cells{};
    int count = 0;
    int region = -1;
};

struct Candidate {
    Move move;
    double total = 0;
    int tests = 0;
};

struct Plan {
    uint64_t hash = 0;
    uint64_t regions = 0;
    int count = 0;
    int paint = 0;
    double solo = 0;
    double scale = 0;
    double rate = 0;
    array<int16_t, MAX_PATH> cells;

    Plan() {}
};

struct Analysis {
    vector<Plan> plans;
    vector<int> solo;
    vector<int> ranked;
    vector<int16_t> sequence;
};

using Analyses = array<Analysis, 2>;

class Railway {
public:
    void readMap() {
        cin >> myId >> width >> height;
        root.owner.fill(INKED);
        townAt.fill(-1);
        for (int y = 0; y < height; y++)
            for (int x = 0; x < width; x++) {
                const int cell = cellAt(x, y);
                cells.push_back(cell);
                cin >> regionOf[cell] >> terrain[cell];
                regionCount = max(regionCount, regionOf[cell] + 1);
                uint64_t key = (cell + 1) * 0x9E3779B97F4A7C15ull;
                key = (key ^ (key >> 30)) * 0xBF58476D1CE4E5B9ull;
                hashes[cell] = key ^ (key >> 27);
            }
        regionCells.resize(regionCount);
        for (int cell : cells) regionCells[regionOf[cell]].push_back(cell);
        int townCount;
        cin >> townCount;
        towns.resize(townCount);
        requesters.resize(townCount);
        for (int i = 0; i < townCount; i++) {
            int id, x, y;
            string desired;
            cin >> id >> x >> y >> desired;
            towns[id].cell = cellAt(x, y);
            towns[id].desired = parseIds(desired);
            townAt[towns[id].cell] = id;
            townRegions |= 1ull << regionOf[towns[id].cell];
        }
        for (const Town& town : towns)
            for (int target : town.desired) requesters[target].push_back(town.cell);
        chooseSources();
    }

    bool readTurn() {
        int myScore, rivalScore;
        if (!(cin >> myScore)) return false;
        start = Clock::now();
        cin >> rivalScore;
        root.lead = myScore - rivalScore;
        root.inked = 0;
        for (int cell : cells) {
            int owner, unstable, inked;
            string connections;
            cin >> owner >> unstable >> inked >> connections;
            root.owner[cell] = townAt[cell] >= 0 ? TOWN : inked ? INKED : owner == 2 ? NEUTRAL : owner < 0 ? FREE : owner == myId ? 0 : 1;
            root.instability[regionOf[cell]] = unstable;
            if (inked) root.inked |= 1ull << regionOf[cell];
        }
        root.turn++;
        return true;
    }

    string play() {
        const Move move = search();
        ostringstream actions;
        for (int i = 0; i < move.count; i++)
            actions << "PLACE_TRACKS " << move.cells[i] % STRIDE - 1 << ' ' << move.cells[i] / STRIDE - 1 << ';';
        if (move.region >= 0) actions << "DISRUPT " << move.region << ';';
        string text = actions.str();
        if (text.empty()) return "WAIT";
        text.pop_back();
        return text;
    }

private:
    int myId = 0;
    int width = 0;
    int height = 0;
    int regionCount = 0;
    uint64_t townRegions = 0;
    Clock::time_point start;
    vector<int> cells;
    array<int, GRID> regionOf{};
    array<int, GRID> terrain{};
    array<int, GRID> townAt{};
    array<uint64_t, GRID> hashes{};
    vector<vector<int>> regionCells;
    vector<Town> towns;
    vector<vector<int>> requesters;
    vector<Source> sources;
    Board root;
    array<vector<int16_t>, 2> futures;
    int salt = 0;

    array<int16_t, GRID> queue;
    array<pair<int16_t, int16_t>, 4 * GRID> undo;
    array<array<int16_t, 256>, 64> buckets;
    array<int16_t, GRID> reach;
    array<int16_t, GRID> previous;
    array<uint8_t, GRID> costs;
    array<int, GRID> stamps{};
    int stamp = 0;

    static int cellAt(int x, int y) { return (y + 1) * STRIDE + x + 1; }

    static vector<int> parseIds(const string& text) {
        vector<int> ids;
        stringstream stream(text);
        string token;
        while (getline(stream, token, ','))
            if (!token.empty() && token.find_first_not_of("0123456789") == string::npos) ids.push_back(stoi(token));
        return ids;
    }

    void chooseSources() {
        vector<vector<int>> links(towns.size());
        for (size_t from = 0; from < towns.size(); from++)
            for (int to : towns[from].desired) {
                links[from].push_back(to);
                links[to].push_back(from);
            }
        while (true) {
            size_t best = 0;
            for (size_t i = 1; i < links.size(); i++)
                if (links[i].size() > links[best].size()) best = i;
            if (links[best].empty()) return;
            sources.push_back({towns[best].cell, links[best]});
            for (int other : links[best]) links[other].erase(find(links[other].begin(), links[other].end(), int(best)));
            links[best].clear();
        }
    }

    double elapsed() const { return chrono::duration<double, milli>(Clock::now() - start).count(); }
    int limit() const { return root.turn == 1 ? FIRST_TURN_MS : TURN_MS; }

    static int valueOf(int8_t owner) { return (owner == 0) - (owner == 1); }

    void spread(const array<int8_t, GRID>& owner, int origin, array<int16_t, GRID>& distance) {
        distance.fill(UNREACHED);
        int head = 0, tail = 0;
        queue[tail++] = origin;
        distance[origin] = 0;
        while (head < tail) {
            const int cell = queue[head++];
            const int16_t next = distance[cell] + 1;
            for (int direction : DIRECTIONS) {
                const int other = cell + direction;
                if (owner[other] < 0 || distance[other] <= next) continue;
                distance[other] = next;
                queue[tail++] = other;
            }
        }
    }

    int trace(const array<int8_t, GRID>& owner, const array<int16_t, GRID>& distance, int cell, uint64_t& crossed) const {
        int total = 0;
        for (int left = distance[cell]; left > 1; left--) {
            const int16_t wanted = left - 1;
            cell += distance[cell - STRIDE] == wanted ? -STRIDE : distance[cell + 1] == wanted ? 1 : distance[cell + STRIDE] == wanted ? STRIDE : -1;
            total += valueOf(owner[cell]);
            crossed |= 1ull << regionOf[cell];
        }
        return total;
    }

    void connect(const array<int8_t, GRID>& owner, Links& links) {
        links.total = 0;
        links.used = 0;
        for (size_t target = 0; target < towns.size(); target++) {
            links.subtotal[target] = 0;
            if (requesters[target].empty()) continue;
            spread(owner, towns[target].cell, links.distance[target]);
            for (size_t i = 0; i < requesters[target].size(); i++) {
                links.balance[target][i] = 0;
                links.crossed[target][i] = 0;
                const int cell = requesters[target][i];
                if (links.distance[target][cell] == UNREACHED) continue;
                links.balance[target][i] = trace(owner, links.distance[target], cell, links.crossed[target][i]);
                links.subtotal[target] += links.balance[target][i];
                links.used |= links.crossed[target][i];
            }
            links.total += links.subtotal[target];
        }
    }

    int balanceWith(array<int8_t, GRID>& owner, Links& links, int player, const Plan& plan) {
        array<int8_t, MAX_PATH> saved;
        array<int16_t, MAX_PATH> added;
        int addedCount = 0;
        for (int i = 0; i < plan.count; i++) {
            const int cell = plan.cells[i];
            saved[i] = owner[cell];
            if (saved[i] < 0) added[addedCount++] = cell;
            owner[cell] = player;
        }
        array<int16_t, 4 * MAX_PATH> contacts;
        int contactCount = 0;
        for (int i = 0; i < addedCount; i++) owner[added[i]] = FREE;
        for (int i = 0; i < addedCount; i++)
            for (int direction : DIRECTIONS)
                if (owner[added[i] + direction] >= 0) contacts[contactCount++] = added[i] + direction;
        for (int i = 0; i < addedCount; i++) owner[added[i]] = player;
        const bool converted = addedCount < plan.count;
        int total = 0;
        for (size_t target = 0; target < towns.size(); target++) {
            if (requesters[target].empty()) continue;
            array<int16_t, GRID>& distance = links.distance[target];
            int undoCount = 0, tail = 0;
            stamp++;
            if (!converted) {
                int nearest = UNREACHED, farthest = 0;
                for (int i = 0; i < contactCount; i++) {
                    nearest = min<int>(nearest, distance[contacts[i]]);
                    farthest = max<int>(farthest, distance[contacts[i]]);
                }
                if (nearest == UNREACHED || farthest - nearest < 2) {
                    total += links.subtotal[target];
                    continue;
                }
            }
            const auto relax = [&](int cell) {
                const int16_t near = 1 + min({distance[cell - STRIDE], distance[cell + 1], distance[cell + STRIDE], distance[cell - 1]});
                if (near >= distance[cell]) return;
                undo[undoCount++] = {int16_t(cell), distance[cell]};
                distance[cell] = near;
                stamps[cell] = stamp;
                queue[tail++] = cell;
            };
            for (int i = 0; i < addedCount; i++) relax(added[i]);
            for (int i = addedCount - 1; i >= 0; i--) relax(added[i]);
            bool ambiguous = converted;
            for (int head = 0; head < tail; head++) {
                const int cell = queue[head];
                const int16_t next = distance[cell] + 1;
                for (int direction : DIRECTIONS) {
                    const int other = cell + direction;
                    if (distance[other] < next || owner[other] < 0) continue;
                    if (distance[other] == next) {
                        ambiguous |= stamps[other] != stamp;
                        continue;
                    }
                    if (undoCount + 2 * MAX_PATH >= int(undo.size()) || tail >= GRID) continue;
                    undo[undoCount++] = {int16_t(other), distance[other]};
                    distance[other] = next;
                    stamps[other] = stamp;
                    queue[tail++] = other;
                }
            }
            if (!undoCount && !converted) {
                total += links.subtotal[target];
                continue;
            }
            const vector<int>& from = requesters[target];
            uint64_t ignored = 0;
            for (size_t i = 0; i < from.size(); i++) {
                if (!ambiguous && stamps[from[i]] != stamp) total += links.balance[target][i];
                else if (distance[from[i]] < UNREACHED) total += trace(owner, distance, from[i], ignored);
            }
            while (undoCount > 0) {
                undoCount--;
                distance[undo[undoCount].first] = undo[undoCount].second;
            }
        }
        for (int i = 0; i < plan.count; i++) owner[plan.cells[i]] = saved[i];
        return total;
    }

    int balanceWithout(Board& board, const Links& links, int region) {
        array<int8_t, 64> saved;
        const vector<int>& removed = regionCells[region];
        for (size_t i = 0; i < removed.size(); i++) {
            saved[i] = board.owner[removed[i]];
            board.owner[removed[i]] = INKED;
        }
        int total = links.total;
        for (size_t target = 0; target < towns.size(); target++) {
            bool ready = false;
            for (size_t i = 0; i < requesters[target].size(); i++) {
                if (!(links.crossed[target][i] >> region & 1)) continue;
                if (!ready) spread(board.owner, towns[target].cell, reach);
                ready = true;
                total -= links.balance[target][i];
                uint64_t ignored = 0;
                if (reach[requesters[target][i]] < UNREACHED) total += trace(board.owner, reach, requesters[target][i], ignored);
            }
        }
        for (size_t i = 0; i < removed.size(); i++) board.owner[removed[i]] = saved[i];
        return total;
    }

    void prepareCosts(const Board& board, const Style& style, int player) {
        const int first = player == 0 ? style.own : style.rival;
        const int second = player == 0 ? style.rival : style.own;
        array<array<uint8_t, 6>, 3> table;
        for (int type = 0; type < 3; type++)
            table[type] = {255, uint8_t(style.terrain[type]), uint8_t(first), uint8_t(second), uint8_t(style.rival), 1};
        for (int cell = 0; cell < GRID; cell++) costs[cell] = table[terrain[cell]][board.owner[cell] + 2];
        if (!style.avoidFragile) return;
        for (int region = 0; region < regionCount; region++) {
            if ((townRegions | board.inked) >> region & 1) continue;
            const int extra = FRAGILE_COST * (1 + min<int>(3, board.instability[region]));
            for (int cell : regionCells[region]) costs[cell] += extra;
        }
    }

    void shortestPaths(const Source& source) {
        array<int, 64> count{};
        reach.fill(UNREACHED);
        reach[source.cell] = 0;
        buckets[0][count[0]++] = source.cell;
        int queued = 1, pending = source.targets.size();
        for (int cost = 0; queued > 0; cost++) {
            const int slot = cost & 63;
            for (int k = 0; k < count[slot]; k++) {
                const int cell = buckets[slot][k];
                queued--;
                if (reach[cell] != cost) continue;
                if (townAt[cell] >= 0 && find(source.targets.begin(), source.targets.end(), townAt[cell]) != source.targets.end() && --pending == 0) return;
                for (int direction : DIRECTIONS) {
                    const int next = cell + direction;
                    const int reached = cost + costs[next];
                    if (reached >= reach[next] || costs[next] == 255) continue;
                    int& used = count[reached & 63];
                    if (used == 256) continue;
                    reach[next] = reached;
                    previous[next] = cell;
                    buckets[reached & 63][used++] = next;
                    queued++;
                }
            }
            count[slot] = 0;
        }
    }

    static bool contains(const vector<Plan>& plans, size_t count, uint64_t hash) {
        for (size_t i = 0; i < count; i++)
            if (plans[i].hash == hash) return true;
        return false;
    }

    void addPlans(const Board& board, const Style& style, int player, vector<Plan>& plans) {
        prepareCosts(board, style, player);
        for (const Source& source : sources) {
            shortestPaths(source);
            for (int target : source.targets) {
                int cell = towns[target].cell;
                if (reach[cell] == UNREACHED) continue;
                plans.emplace_back();
                Plan& plan = plans.back();
                for (; cell != source.cell; cell = previous[cell]) {
                    plan.regions |= 1ull << regionOf[cell];
                    if (board.owner[cell] != FREE || plan.count == MAX_PATH) continue;
                    plan.cells[plan.count++] = cell;
                    plan.hash ^= hashes[cell];
                }
                if (plan.count == 0 || plan.count == MAX_PATH || contains(plans, plans.size() - 1, plan.hash)) plans.pop_back();
            }
        }
    }

    void updatePlans(const Board& board, vector<Plan>& plans) const {
        size_t kept = 0;
        for (size_t i = 0; i < plans.size(); i++) {
            Plan& plan = plans[i];
            if (plan.regions & board.inked) continue;
            int count = 0;
            for (int k = 0; k < plan.count; k++) {
                const int cell = plan.cells[k];
                if (board.owner[cell] == FREE) plan.cells[count++] = cell;
                else plan.hash ^= hashes[cell];
            }
            plan.count = count;
            if (count == 0 || contains(plans, kept, plan.hash)) continue;
            if (kept != i) plans[kept] = plan;
            kept++;
        }
        plans.resize(kept);
    }

    double discounted(int turns) const {
        static const array<double, GAME_TURNS + 2> table = [] {
            array<double, GAME_TURNS + 2> values{};
            for (int i = 0; i < GAME_TURNS + 2; i++) values[i] = HORIZON * (1 - exp(-i / HORIZON));
            return values;
        }();
        return table[max(0, turns)];
    }

    void measure(const Board& board, int player, Plan& plan) const {
        array<int, 3> count = {0, 0, 0};
        uint32_t hash = 2166136261u + (player == 0 ? myId : 1 - myId) + 7919 * salt;
        for (int i = 0; i < plan.count; i++) count[terrain[plan.cells[i]]]++;
        hash = (hash ^ uint32_t(plan.hash)) * 16777619u;
        const auto [plains, rivers, mountains] = count;
        plan.paint = plains + 2 * rivers + 3 * mountains;
        const int turns = mountains + rivers + (max(0, plains - rivers) + PAINT_PER_TURN - 1) / PAINT_PER_TURN;
        double chance = 1;
        for (uint64_t regions = plan.regions & ~townRegions; regions; regions &= regions - 1)
            chance *= max(0.1, 1 - REGION_RISK - INSTABILITY_RISK * board.instability[__builtin_ctzll(regions)]);
        const double jitter = 1 + (salt ? SIM_JITTER : JITTER) * ((hash >> 8) % 1000) / 1000.0;
        plan.scale = discounted(GAME_TURNS - board.turn + 2 - turns) * chance * jitter / plan.paint;
    }

    static void sortByRate(const vector<Plan>& plans, vector<int>& order, size_t count) {
        sort(order.begin(), order.begin() + count, [&](int a, int b) { return plans[a].rate > plans[b].rate; });
    }

    void rankSolo(Board& board, Links& links, int player, Analysis& analysis) {
        const int sign = player == 0 ? 1 : -1;
        analysis.solo.resize(analysis.plans.size());
        for (size_t i = 0; i < analysis.plans.size(); i++) {
            Plan& plan = analysis.plans[i];
            measure(board, player, plan);
            plan.solo = sign * (balanceWith(board.owner, links, player, plan) - links.total);
            plan.rate = plan.solo * plan.scale;
            analysis.solo[i] = i;
        }
        sortByRate(analysis.plans, analysis.solo, analysis.solo.size());
    }

    void trim(Analysis& analysis) const {
        if (analysis.plans.size() <= size_t(KEPT_PLANS)) return;
        vector<Plan> kept;
        kept.reserve(size_t(KEPT_PLANS));
        for (size_t i = 0; i < size_t(KEPT_PLANS); i++) kept.push_back(analysis.plans[analysis.solo[i]]);
        analysis.plans = move(kept);
        analysis.solo.resize(analysis.plans.size());
        for (size_t i = 0; i < analysis.solo.size(); i++) analysis.solo[i] = i;
    }

    void rankMixed(const Board& board, int player, Analysis& analysis, const vector<int16_t>& rivalCells, size_t limit) {
        const int sign = player == 0 ? 1 : -1;
        array<int8_t, GRID> contested = board.owner;
        for (int cell : rivalCells)
            if (contested[cell] == FREE) contested[cell] = 1 - player;
        static Links links;
        connect(contested, links);
        analysis.ranked = analysis.solo;
        const size_t mixed = min(limit, analysis.ranked.size());
        for (size_t i = 0; i < mixed; i++) {
            Plan& plan = analysis.plans[analysis.ranked[i]];
            const double gain = sign * (balanceWith(contested, links, player, plan) - links.total);
            plan.rate = (plan.solo + RIVAL_MIX * (gain - plan.solo)) * plan.scale;
        }
        sortByRate(analysis.plans, analysis.ranked, mixed);
    }

    void buildSequence(Analysis& analysis, const vector<int16_t>& future) const {
        analysis.sequence.clear();
        if (!analysis.solo.empty()) {
            const Plan& plan = analysis.plans[analysis.solo[0]];
            if (plan.rate > 0) analysis.sequence.assign(plan.cells.begin(), plan.cells.begin() + plan.count);
        }
        analysis.sequence.insert(analysis.sequence.end(), future.begin(), future.end());
    }

    template <size_t N>
    void addStyles(const Board& board, const array<Style, N>& styles, size_t count, int player, vector<Plan>& plans) {
        for (size_t i = 0; i < count; i++) addPlans(board, styles[i], player, plans);
    }

    void analyseRoot(Links& links, Analyses& analyses) {
        connect(root.owner, links);
        vector<Plan> shared;
        addStyles(root, SHARED_STYLES, SHARED_STYLES.size(), 0, shared);
        for (int player = 0; player < 2; player++) {
            Analysis& analysis = analyses[player];
            analysis.plans = shared;
            addStyles(root, OWN_STYLES, OWN_STYLES.size(), player, analysis.plans);
            rankSolo(root, links, player, analysis);
            futures[player] = predictFuture(root, player, analysis);
            buildSequence(analysis, futures[player]);
        }
        for (int player = 0; player < 2; player++) rankMixed(root, player, analyses[player], analyses[1 - player].sequence, 1000);
    }

    void analyseNext(Board& board, Links& links, Analyses& analyses) {
        connect(board.owner, links);
        vector<Plan> shared;
        addPlans(board, SHARED_STYLES[board.turn % 3], 0, shared);
        for (int player = 0; player < 2; player++) {
            Analysis& analysis = analyses[player];
            updatePlans(board, analysis.plans);
            for (const Plan& plan : shared)
                if (!contains(analysis.plans, analysis.plans.size(), plan.hash)) analysis.plans.push_back(plan);
            addPlans(board, OWN_STYLES[board.turn % 2], player, analysis.plans);
            rankSolo(board, links, player, analysis);
            trim(analysis);
            buildSequence(analysis, futures[player]);
        }
        for (int player = 0; player < 2; player++)
            rankMixed(board, player, analyses[player], analyses[1 - player].sequence, MIXED_PLANS);
    }

    Analysis freshAnalysis(Board& board, Links& links, int player) {
        Analysis analysis;
        addStyles(board, SHARED_STYLES, 3, 0, analysis.plans);
        addStyles(board, OWN_STYLES, 2, player, analysis.plans);
        rankSolo(board, links, player, analysis);
        return analysis;
    }

    vector<int16_t> predictFuture(const Board& board, int player, const Analysis& analysis) {
        vector<int16_t> future;
        Board next = board;
        static Links links;
        Analysis stage = analysis;
        for (int i = 0; i < FUTURE_STAGES; i++) {
            if (stage.solo.empty() || stage.plans[stage.solo[0]].rate <= 0) break;
            const Plan& plan = stage.plans[stage.solo[0]];
            for (int k = 0; k < plan.count; k++) next.owner[plan.cells[k]] = player;
            connect(next.owner, links);
            stage = freshAnalysis(next, links, player);
            if (stage.solo.empty() || stage.plans[stage.solo[0]].rate <= 0) break;
            const Plan& chosen = stage.plans[stage.solo[0]];
            future.insert(future.end(), chosen.cells.begin(), chosen.cells.begin() + chosen.count);
        }
        return future;
    }

    int nextCell(const Board& board, const Plan& plan, int paint, const vector<int16_t>& rivalCells) const {
        int best = -1;
        int bestScore = -1000;
        for (int i = 0; i < plan.count; i++) {
            const int cell = plan.cells[i];
            if (board.owner[cell] != FREE || terrain[cell] >= paint) continue;
            const int region = regionOf[cell];
            int value = 10 * terrain[cell] - (townRegions >> region & 1 ? 0 : 1 + board.instability[region]);
            if (value + 1 <= bestScore) continue;
            value += find(rivalCells.begin(), rivalCells.end(), cell) != rivalCells.end();
            if (value <= bestScore) continue;
            bestScore = value;
            best = cell;
        }
        return best;
    }

    bool follow(Board& board, int player, const Plan& plan, const vector<int16_t>& rivalCells, int& paint, Move& move) const {
        int cell;
        while (paint > 0 && (cell = nextCell(board, plan, paint, rivalCells)) >= 0) {
            paint -= terrain[cell] + 1;
            board.owner[cell] = player;
            move.cells[move.count++] = cell;
        }
        return all_of(plan.cells.begin(), plan.cells.begin() + plan.count, [&](int c) { return board.owner[c] != FREE; });
    }

    Move chooseBuild(Board& board, int player, const Analyses& analyses, int forced, bool deep) {
        const Analysis& analysis = analyses[player];
        const vector<int16_t>& rivalCells = analyses[1 - player].sequence;
        Move move;
        int paint = PAINT_PER_TURN;
        vector<int> order = analysis.ranked;
        if (forced > 0) rotate(order.begin(), order.begin() + forced, order.begin() + forced + 1);
        for (size_t i = 0; i < order.size() && paint > 0; i++) {
            const Plan& plan = analysis.plans[order[i]];
            if (plan.rate <= 0) break;
            if (!follow(board, player, plan, rivalCells, paint, move)) continue;
            if (paint > 0) extend(board, player, analysis, rivalCells, paint, move, deep);
            break;
        }
        if (paint > 0 && move.count == 0) bypass(board, player, rivalCells, paint, move, deep);
        return move;
    }

    void extend(Board& board, int player, const Analysis& analysis, const vector<int16_t>& rivalCells, int& paint, Move& move, bool deep) {
        static Links links;
        bool complete = true;
        while (paint > 0 && complete) {
            connect(board.owner, links);
            Analysis next;
            if (deep) next = freshAnalysis(board, links, player);
            else {
                next.plans = analysis.plans;
                updatePlans(board, next.plans);
                rankSolo(board, links, player, next);
            }
            rankMixed(board, player, next, rivalCells, MIXED_PLANS);
            const int before = paint;
            complete = false;
            for (size_t i = 0; i < next.ranked.size() && paint > 0 && !complete; i++) {
                const Plan& plan = next.plans[next.ranked[i]];
                if (plan.rate <= 0) break;
                complete = follow(board, player, plan, rivalCells, paint, move);
            }
            if (paint == before) return;
        }
    }

    void inkRegion(Board& board, int region) const {
        board.inked |= 1ull << region;
        for (int cell : regionCells[region]) board.owner[cell] = INKED;
    }

    void bypass(Board& board, int player, const vector<int16_t>& rivalCells, int& paint, Move& move, bool deep) {
        const int sign = player == 0 ? 1 : -1;
        static Links links;
        connect(board.owner, links);
        int weakest = -1;
        double worst = 0;
        for (uint64_t regions = links.used & ~townRegions; regions; regions &= regions - 1) {
            const int region = __builtin_ctzll(regions);
            const double loss = double(sign * (links.total - balanceWithout(board, links, region))) / max(1, INK_THRESHOLD - board.instability[region]);
            if (loss <= worst) continue;
            worst = loss;
            weakest = region;
        }
        if (weakest < 0) return;
        Board after = board;
        inkRegion(after, weakest);
        connect(after.owner, links);
        Analysis next;
        if (deep) next = freshAnalysis(after, links, player);
        else {
            addPlans(after, SHARED_STYLES[0], 0, next.plans);
            rankSolo(after, links, player, next);
        }
        for (int i : next.solo) {
            if (next.plans[i].rate <= 0 || paint == 0) return;
            follow(board, player, next.plans[i], rivalCells, paint, move);
        }
    }

    static double regret(const Analysis& analysis, int region) {
        if (analysis.solo.empty()) return 0;
        const auto rate = [&](int i) { return max(0.0, analysis.plans[i].solo * analysis.plans[i].scale); };
        const double top = rate(analysis.solo[0]);
        for (int i : analysis.solo)
            if (!(analysis.plans[i].regions >> region & 1)) return top - rate(i);
        return top;
    }

    vector<pair<double, int>> disruptOptions(Board& board, int player, const Analysis& rival) {
        static Links links;
        connect(board.owner, links);
        vector<pair<double, int>> options;
        const int sign = player == 0 ? 1 : -1;
        const int turnsLeft = GAME_TURNS - board.turn + 1;
        array<int, MAX_REGIONS> idle{};
        for (int cell : cells) {
            const int value = valueOf(board.owner[cell]);
            if (value) idle[regionOf[cell]] -= sign * value * (terrain[cell] + 1);
        }
        for (int region = 0; region < regionCount; region++) {
            if ((townRegions | board.inked) >> region & 1) continue;
            const int hits = max(1, INK_THRESHOLD - board.instability[region]);
            const int change = links.used >> region & 1 ? balanceWithout(board, links, region) - links.total : 0;
            const double gain = sign * change + RIVAL_POTENTIAL * regret(rival, region) + IDLE_TRACK_VALUE * idle[region]
                + (sign * board.lead > 0 ? LEAD_BONUS : 0);
            const double value = gain * discounted(turnsLeft - hits + 1) / hits;
            if (value > 0) options.emplace_back(value, region);
        }
        sort(options.rbegin(), options.rend());
        return options;
    }

    Move decide(Board board, int player, const Analyses& analyses, bool deep) {
        Move move = chooseBuild(board, player, analyses, 0, deep);
        const auto options = disruptOptions(board, player, analyses[1 - player]);
        if (!options.empty()) move.region = options[0].second;
        return move;
    }

    int advance(Board& board, const Move& mine, const Move& theirs) {
        static Links links;
        for (int i = 0; i < mine.count; i++) board.owner[mine.cells[i]] = 0;
        for (int i = 0; i < theirs.count; i++) {
            int8_t& owner = board.owner[theirs.cells[i]];
            owner = owner == 0 ? NEUTRAL : 1;
        }
        for (int region : {mine.region, theirs.region})
            if (region >= 0) board.instability[region]++;
        for (int region : {mine.region, theirs.region})
            if (region >= 0 && board.instability[region] >= INK_THRESHOLD) inkRegion(board, region);
        board.turn++;
        connect(board.owner, links);
        board.lead += links.total;
        return links.total;
    }

    bool simulate(const Analyses& initial, const Move& mine, const Move& theirs, double& total) {
        Board board = root;
        Analyses analyses = initial;
        static Links links;
        total = advance(board, mine, theirs);
        double weight = SEARCH_DISCOUNT;
        for (int t = 1; t < SEARCH_TURNS && board.turn <= GAME_TURNS; t++) {
            if (elapsed() > limit()) return false;
            analyseNext(board, links, analyses);
            const Move first = decide(board, 0, analyses, false);
            const Move second = decide(board, 1, analyses, false);
            total += weight * advance(board, first, second);
            weight *= SEARCH_DISCOUNT;
        }
        return true;
    }

    static bool sameBuild(const Move& a, const Move& b) {
        if (a.count != b.count) return false;
        return all_of(a.cells.begin(), a.cells.begin() + a.count, [&](int cell) { return find(b.cells.begin(), b.cells.begin() + b.count, cell) != b.cells.begin() + b.count; });
    }

    Move search() {
        static Links links;
        static Analyses analyses;
        analyseRoot(links, analyses);
        const Move theirs = decide(root, 1, analyses, true);
        vector<Move> builds;
        vector<vector<pair<double, int>>> targets;
        const vector<int>& ranked = analyses[0].ranked;
        for (size_t i = 0; i < max<size_t>(1, ranked.size()) && builds.size() < size_t(BUILD_OPTIONS); i++) {
            if (i > 0 && (analyses[0].plans[ranked[i]].rate <= 0 || elapsed() > limit() / 3)) break;
            Board board = root;
            Move move = chooseBuild(board, 0, analyses, i, true);
            if (any_of(builds.begin(), builds.end(), [&](const Move& other) { return sameBuild(move, other); })) continue;
            targets.push_back(disruptOptions(board, 0, analyses[1]));
            if (!targets.back().empty()) move.region = targets.back()[0].second;
            builds.push_back(move);
        }
        const vector<Move> replies = rivalReplies(analyses, theirs);
        vector<Candidate> candidates;
        const auto test = [&](Candidate& candidate, int scenario) {
            salt = scenario;
            double value = 0;
            const bool done = simulate(analyses, candidate.move, replies[scenario % replies.size()], value);
            salt = 0;
            if (!done) return false;
            candidate.total += value;
            candidate.tests++;
            return true;
        };
        for (const Move& build : builds) {
            candidates.push_back({build, 0, 0});
            if (!test(candidates.back(), 0)) break;
        }
        const auto better = [&](const Candidate& a, const Candidate& b) { return a.tests != b.tests ? a.tests > b.tests : a.total > b.total; };
        size_t best = 0;
        for (size_t i = 1; i < candidates.size(); i++)
            if (candidates[i].tests && candidates[i].total > candidates[best].total + (best == 0 ? SWITCH_MARGIN : 0)) best = i;
        const Move leader = candidates[best].move;
        candidates[0].total += SWITCH_MARGIN;
        for (size_t i = 1; i < targets[best].size() && i < size_t(DISRUPT_OPTIONS); i++) {
            Candidate candidate{leader, 0, 0};
            candidate.move.region = targets[best][i].second;
            if (!test(candidate, 0)) break;
            candidates.push_back(candidate);
        }
        for (int scenario = 1; scenario < SCENARIOS; scenario++) {
            stable_sort(candidates.begin(), candidates.end(), better);
            const size_t finalists = min(candidates.size(), size_t(max(2, FINALISTS - (scenario - 1) / 2)));
            bool done = true;
            for (size_t i = 0; i < finalists && done; i++)
                if (candidates[i].tests == scenario) done = test(candidates[i], scenario);
            if (!done) {
                for (Candidate& candidate : candidates) {
                    if (candidate.tests <= scenario) continue;
                    candidate.total *= double(scenario) / candidate.tests;
                    candidate.tests = scenario;
                }
                break;
            }
        }
        return min_element(candidates.begin(), candidates.end(), better)->move;
    }

    vector<Move> rivalReplies(const Analyses& analyses, const Move& usual) {
        vector<Move> replies = {usual, usual};
        Board board = root;
        for (int i = 0; i < usual.count; i++) board.owner[usual.cells[i]] = 1;
        const auto options = disruptOptions(board, 1, analyses[0]);
        const vector<int>& ranked = analyses[1].ranked;
        for (size_t i = 1; i < 3; i++) {
            if (i < ranked.size() && analyses[1].plans[ranked[i]].rate > 0) {
                Board other = root;
                Move move = chooseBuild(other, 1, analyses, i, false);
                move.region = usual.region;
                replies.push_back(move);
            }
            if (i < options.size()) {
                Move move = usual;
                move.region = options[i].second;
                replies.push_back(move);
            }
        }
        return replies;
    }
};

int main() {
    ios::sync_with_stdio(false);
    Railway railway;
    railway.readMap();
    while (railway.readTurn()) cout << railway.play() << endl;
}