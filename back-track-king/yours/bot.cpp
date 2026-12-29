#pragma GCC optimize("O3,inline")
#include <algorithm>
#include <array>
#include <bitset>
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

constexpr int MAX_CELLS = 600;
constexpr int MAX_TOWNS = 12;
constexpr int GAME_TURNS = 100;
constexpr int PAINT_PER_TURN = 3;
constexpr int INK_THRESHOLD = 4;
constexpr int BLOCKED = 1 << 28;
constexpr int FIRST_TURN_MS = 200;
constexpr int TURN_MS = 26;

constexpr int FRAGILE_COST = 3;
constexpr double PLAN_HORIZON = 20;
constexpr int FOE_DEPTH = 3;
constexpr double CONTESTED_FIRST = 1;
constexpr double SAFE_FIRST = 1;
constexpr double LEAD_BONUS = 0.5;
constexpr double JITTER = 0.03;
constexpr double FOE_PLAN_MIX = 0.6;
constexpr double FOE_POTENTIAL = 0.15;
constexpr double DISRUPT_HORIZON = 20;
constexpr double IDLE_TRACK_VALUE = 0.7;
constexpr double REGION_RISK = 0.1;
constexpr double INSTABILITY_RISK = 0.25;

struct Weights {
    array<int, 3> terrain;
    int ownTrack;
    int foeTrack;
    bool avoidFragile;
};

constexpr array<Weights, 10> ROUTE_STYLES = {{
    {{10, 20, 30}, 1, 1, false},
    {{10, 14, 18}, 8, 8, false},
    {{10, 20, 30}, 1, 9, false},
    {{10, 16, 24}, 4, 14, false},
    {{10, 26, 34}, 3, 3, false},
    {{10, 20, 30}, 1, 1, true},
    {{10, 14, 18}, 8, 8, true},
    {{10, 20, 30}, 1, 9, true},
    {{10, 16, 24}, 4, 14, true},
    {{10, 26, 34}, 3, 3, true},
}};

struct Town {
    int id = 0;
    int cell = 0;
    vector<int> desired;
};

struct Neighbours {
    int count = 0;
    array<int16_t, 4> cells{};
};

struct Income {
    int mine = 0;
    int foe = 0;

    double balance() const { return mine - foe; }
};

struct Plan {
    vector<int16_t> cells;
    bitset<MAX_CELLS> regions;
    int turns = 0;
    int paint = 0;
    double value = 0;
    double rate = 0;
};

struct Board {
    array<int8_t, MAX_CELLS> owner{};
    array<bool, MAX_CELLS> inked{};

    Board mirrored() const {
        Board other = *this;
        for (int8_t& o : other.owner)
            if (o == 0 || o == 1) o = 1 - o;
        return other;
    }

    void place(const vector<int16_t>& cells, int player) {
        for (int cell : cells)
            if (owner[cell] < 0) owner[cell] = player;
    }
};

class Railway {
public:
    void readMap() {
        cin >> myId >> width >> height;
        size = width * height;
        for (int cell = 0; cell < size; cell++) {
            cin >> regionOf[cell] >> terrain[cell];
            regionCount = max(regionCount, regionOf[cell] + 1);
        }
        regionCells.resize(regionCount);
        hasTown.assign(regionCount, false);
        instability.assign(regionCount, 0);
        for (int cell = 0; cell < size; cell++) {
            regionCells[regionOf[cell]].push_back(cell);
            linkNeighbours(cell);
        }

        int townCount;
        cin >> townCount;
        towns.resize(townCount);
        for (Town& town : towns) {
            int x, y;
            string desired;
            cin >> town.id >> x >> y >> desired;
            town.cell = y * width + x;
            town.desired = parseIds(desired);
            isTown[town.cell] = true;
            hasTown[regionOf[town.cell]] = true;
        }
        for (Town& town : towns) {
            vector<int> indices;
            for (int id : town.desired)
                for (int i = 0; i < townCount; i++)
                    if (towns[i].id == id) indices.push_back(i);
            town.desired = indices;
            for (int target : indices) requesters[target].push_back(town.cell);
        }
    }

    bool readTurn() {
        int myScore, foeScore;
        if (!(cin >> myScore)) return false;
        start = Clock::now();
        cin >> foeScore;
        lead = myScore - foeScore;
        for (int cell = 0; cell < size; cell++) {
            int owner, unstable, inked;
            string connections;
            cin >> owner >> unstable >> inked >> connections;
            board.owner[cell] = owner == 2 ? 2 : owner < 0 ? -1 : owner == myId ? 0 : 1;
            board.inked[cell] = inked != 0;
            instability[regionOf[cell]] = unstable;
        }
        turn++;
        return true;
    }

    string play() {
        string actions = build();
        actions += disrupt();
        if (actions.empty()) return "WAIT";
        actions.pop_back();
        return actions;
    }

private:
    int myId = 0;
    int width = 0;
    int height = 0;
    int size = 0;
    int regionCount = 0;
    int turn = 0;
    int lead = 0;
    Clock::time_point start;
    array<int, MAX_CELLS> regionOf{};
    array<int, MAX_CELLS> terrain{};
    array<bool, MAX_CELLS> isTown{};
    array<Neighbours, MAX_CELLS> neighbours{};
    array<vector<int>, MAX_TOWNS> requesters;
    vector<vector<int>> regionCells;
    vector<char> hasTown;
    vector<int> instability;
    vector<Town> towns;
    Board board;
    array<bool, MAX_CELLS> contested{};

    static vector<int> parseIds(const string& text) {
        vector<int> ids;
        stringstream stream(text);
        string token;
        while (getline(stream, token, ','))
            if (!token.empty() && token.find_first_not_of("0123456789") == string::npos)
                ids.push_back(stoi(token));
        return ids;
    }

    void linkNeighbours(int cell) {
        const int x = cell % width, y = cell / width;
        Neighbours& n = neighbours[cell];
        if (y > 0) n.cells[n.count++] = cell - width;
        if (x + 1 < width) n.cells[n.count++] = cell + 1;
        if (y + 1 < height) n.cells[n.count++] = cell + width;
        if (x > 0) n.cells[n.count++] = cell - 1;
    }

    bool outOfTime() const {
        const int limit = turn == 1 ? FIRST_TURN_MS : TURN_MS;
        return Clock::now() - start > chrono::milliseconds(limit);
    }

    Income income(const Board& b) const {
        Income total;
        array<int16_t, MAX_CELLS> distance;
        array<int16_t, MAX_CELLS> queue;
        for (size_t target = 0; target < towns.size(); target++) {
            if (requesters[target].empty()) continue;
            fill_n(distance.begin(), size, int16_t(-1));
            int head = 0, tail = 0;
            queue[tail++] = towns[target].cell;
            distance[towns[target].cell] = 0;
            while (head < tail) {
                const int cell = queue[head++];
                const Neighbours& n = neighbours[cell];
                for (int i = 0; i < n.count; i++) {
                    const int next = n.cells[i];
                    if (distance[next] >= 0 || (b.owner[next] < 0 && !isTown[next])) continue;
                    distance[next] = distance[cell] + 1;
                    queue[tail++] = next;
                }
            }
            for (int cell : requesters[target]) {
                if (distance[cell] < 0) continue;
                while (distance[cell] > 0) {
                    const Neighbours& n = neighbours[cell];
                    int next = -1;
                    for (int i = 0; i < n.count && next < 0; i++)
                        if (distance[n.cells[i]] == distance[cell] - 1) next = n.cells[i];
                    cell = next;
                    if (isTown[cell]) continue;
                    if (b.owner[cell] == 0) total.mine++;
                    if (b.owner[cell] == 1) total.foe++;
                }
            }
        }
        return total;
    }

    void entryCosts(const Board& b, const Weights& weights, array<int, MAX_CELLS>& costs) const {
        for (int cell = 0; cell < size; cell++) {
            const int owner = b.owner[cell];
            const int region = regionOf[cell];
            costs[cell] = b.inked[cell] ? BLOCKED
                : isTown[cell] ? 1
                : owner == 0 ? weights.ownTrack
                : owner > 0 ? weights.foeTrack
                : weights.terrain[terrain[cell]];
            if (weights.avoidFragile && !hasTown[region]) costs[cell] += FRAGILE_COST * (1 + min(3, instability[region]));
        }
    }

    void shortestPaths(int source, const vector<int>& targets, const array<int, MAX_CELLS>& costs, array<int16_t, MAX_CELLS>& previous) const {
        static array<array<int16_t, MAX_CELLS>, 64> buckets;
        array<int, 64> count{};
        array<int, MAX_CELLS> distance;
        fill_n(distance.begin(), size, BLOCKED);
        fill_n(previous.begin(), size, int16_t(-1));
        distance[source] = 0;
        previous[source] = source;
        buckets[0][count[0]++] = source;
        int pending = 1;
        int farthest = BLOCKED;
        for (int cost = 0; pending > 0 && cost <= farthest; cost++) {
            const int slot = cost & 63;
            for (int k = 0; k < count[slot]; k++) {
                const int cell = buckets[slot][k];
                pending--;
                if (distance[cell] != cost) continue;
                const Neighbours& n = neighbours[cell];
                for (int i = 0; i < n.count; i++) {
                    const int next = n.cells[i];
                    const int reached = cost + costs[next];
                    if (reached >= distance[next]) continue;
                    distance[next] = reached;
                    previous[next] = cell;
                    int& used = count[reached & 63];
                    if (used < MAX_CELLS) buckets[reached & 63][used++] = next;
                    pending++;
                }
            }
            count[slot] = 0;
            if ((cost & 15) == 15) {
                farthest = 0;
                for (int target : targets) farthest = max(farthest, distance[towns[target].cell]);
            }
        }
    }

    void measure(Plan& plan) const {
        array<int, 3> count = {0, 0, 0};
        for (int cell : plan.cells) count[terrain[cell]]++;
        const auto [plains, rivers, mountains] = count;
        plan.paint = plains + 2 * rivers + 3 * mountains;
        plan.turns = mountains + rivers + (max(0, plains - rivers) + PAINT_PER_TURN - 1) / PAINT_PER_TURN;
    }

    static double discountedTurns(int turns, double horizon) {
        return turns <= 0 ? 0 : horizon * (1 - exp(-turns / horizon));
    }

    double jitter(const Plan& plan) const {
        uint32_t hash = 2166136261u + myId;
        for (int cell : plan.cells) hash = (hash ^ cell) * 16777619u;
        return 1 + JITTER * ((hash >> 8) % 1000) / 1000.0;
    }

    double survival(const Plan& plan) const {
        double chance = 1;
        for (int region = plan.regions._Find_first(); region < regionCount; region = plan.regions._Find_next(region))
            if (!hasTown[region]) chance *= max(0.1, 1 - REGION_RISK - INSTABILITY_RISK * instability[region]);
        return chance;
    }

    vector<Plan> findPlans(const Board& b, int turnsLeft, const Plan* foePlan) const {
        vector<Plan> plans;
        array<int16_t, MAX_CELLS> previous;
        array<int, MAX_CELLS> costs;
        for (const Weights& weights : ROUTE_STYLES) {
            entryCosts(b, weights, costs);
            for (const Town& from : towns) {
                if (from.desired.empty()) continue;
                shortestPaths(from.cell, from.desired, costs, previous);
                for (int target : from.desired) {
                    if (previous[towns[target].cell] < 0) continue;
                    Plan plan;
                    for (int cell = towns[target].cell; cell != from.cell; cell = previous[cell]) {
                        plan.regions.set(regionOf[cell]);
                        if (!isTown[cell] && b.owner[cell] < 0) plan.cells.push_back(cell);
                    }
                    if (plan.cells.empty()) continue;
                    sort(plan.cells.begin(), plan.cells.end());
                    plans.push_back(move(plan));
                }
            }
        }
        sort(plans.begin(), plans.end(), [](const Plan& p, const Plan& q) { return p.cells < q.cells; });
        plans.erase(unique(plans.begin(), plans.end(), [](const Plan& p, const Plan& q) { return p.cells == q.cells; }), plans.end());

        const double current = income(b).balance();
        Board after = b;
        Board contested = b;
        if (foePlan) contested.place(foePlan->cells, 1);
        const double contestedBase = foePlan ? income(contested).balance() : 0;
        for (Plan& plan : plans) {
            measure(plan);
            for (int cell : plan.cells) after.owner[cell] = 0;
            double gain = income(after).balance() - current;
            for (int cell : plan.cells) after.owner[cell] = -1;
            if (foePlan) {
                Board both = b;
                both.place(plan.cells, 0);
                both.place(foePlan->cells, 1);
                gain += FOE_PLAN_MIX * (income(both).balance() - contestedBase - gain);
            }
            plan.value = gain * discountedTurns(turnsLeft - plan.turns + 1, PLAN_HORIZON) * survival(plan) * jitter(plan);
            plan.rate = plan.value / plan.paint;
        }
        sort(plans.begin(), plans.end(), [](const Plan& p, const Plan& q) { return p.rate > q.rate; });
        return plans;
    }

    int nextCell(const Plan& plan, int paint) const {
        int best = -1;
        double bestScore = -1e9;
        for (int cell : plan.cells) {
            if (board.owner[cell] >= 0 || terrain[cell] >= paint) continue;
            const int region = regionOf[cell];
            const double score = 10 * terrain[cell] + CONTESTED_FIRST * contested[cell]
                - SAFE_FIRST * (hasTown[region] ? 0 : 1 + instability[region]);
            if (score <= bestScore) continue;
            bestScore = score;
            best = cell;
        }
        return best;
    }

    Board withoutRegion(const Board& b, int region) const {
        Board after = b;
        for (int cell : regionCells[region]) {
            after.owner[cell] = -1;
            after.inked[cell] = true;
        }
        return after;
    }

    bool isDisruptable(int region) const {
        return !hasTown[region] && !board.inked[regionCells[region][0]];
    }

    int weakestRegion() const {
        const double current = income(board).balance();
        int weakest = -1;
        double worst = 0;
        for (int region = 0; region < regionCount; region++) {
            if (!isDisruptable(region)) continue;
            const double loss = (current - income(withoutRegion(board, region)).balance()) / max(1, INK_THRESHOLD - instability[region]);
            if (loss > worst) {
                worst = loss;
                weakest = region;
            }
        }
        return weakest;
    }

    bool follow(const vector<Plan>& plans, int& paint, ostringstream& actions) {
        for (const Plan& plan : plans) {
            if (plan.rate <= 0 || paint == 0) break;
            int cell;
            while ((cell = nextCell(plan, paint)) >= 0) {
                paint -= terrain[cell] + 1;
                board.owner[cell] = 0;
                actions << "PLACE_TRACKS " << cell % width << ' ' << cell / width << ';';
            }
            if (outOfTime()) continue;
            if (all_of(plan.cells.begin(), plan.cells.end(), [&](int c) { return board.owner[c] >= 0; })) return true;
        }
        return false;
    }

    Plan greedySequence(Board b, int turnsLeft, int depth) const {
        Plan sequence;
        for (int i = 0; i < depth; i++) {
            const vector<Plan> plans = findPlans(b, turnsLeft, nullptr);
            if (plans.empty() || plans[0].rate <= 0) break;
            b.place(plans[0].cells, 0);
            sequence.cells.insert(sequence.cells.end(), plans[0].cells.begin(), plans[0].cells.end());
        }
        return sequence;
    }

    string build() {
        ostringstream actions;
        int paint = PAINT_PER_TURN;
        const int turnsLeft = GAME_TURNS - turn + 1;
        bool finishedPlan = true;
        while (paint > 0 && finishedPlan && !outOfTime()) {
            const Plan foePlan = greedySequence(board.mirrored(), turnsLeft, FOE_DEPTH);
            contested.fill(false);
            for (int cell : foePlan.cells) contested[cell] = true;
            finishedPlan = follow(findPlans(board, turnsLeft, &foePlan), paint, actions);
        }
        if (paint > 0 && !outOfTime()) {
            const int region = weakestRegion();
            if (region >= 0) follow(findPlans(withoutRegion(board, region), turnsLeft, nullptr), paint, actions);
        }
        return actions.str();
    }

    static double regret(const vector<Plan>& plans, int region) {
        for (const Plan& plan : plans)
            if (!plan.regions[region]) return max(0.0, plans[0].rate) - max(0.0, plan.rate);
        return plans.empty() ? 0 : max(0.0, plans[0].rate);
    }

    string disrupt() const {
        vector<Plan> foePlans;
        if (!outOfTime()) foePlans = findPlans(board.mirrored(), GAME_TURNS - turn + 1, nullptr);
        const double current = income(board).balance();
        const int turnsLeft = GAME_TURNS - turn + 1;
        int best = -1;
        double bestValue = 0;
        for (int region = 0; region < regionCount; region++) {
            if (!isDisruptable(region)) continue;
            double idle = 0;
            for (int cell : regionCells[region]) {
                if (board.owner[cell] == 0) idle -= terrain[cell] + 1;
                if (board.owner[cell] == 1) idle += terrain[cell] + 1;
            }
            const int hits = max(1, INK_THRESHOLD - instability[region]);
            const double gain = (income(withoutRegion(board, region)).balance() - current)
                + FOE_POTENTIAL * regret(foePlans, region) + IDLE_TRACK_VALUE * idle
                + (lead > 0 ? LEAD_BONUS : 0);
            const double value = gain * discountedTurns(turnsLeft - hits + 1, DISRUPT_HORIZON) / hits;
            if (value > bestValue) {
                bestValue = value;
                best = region;
            }
        }
        return best < 0 ? "" : "DISRUPT " + to_string(best) + ";";
    }
};

int main() {
    ios::sync_with_stdio(false);
    Railway railway;
    railway.readMap();
    while (railway.readTurn()) cout << railway.play() << endl;
}
