#pragma GCC optimize("O3,inline,omit-frame-pointer,unroll-loops")
#include <iostream>
#include <string>
#include <vector>
#include <algorithm>
#include <chrono>
#include <sstream>
#include <tuple>
#include <map>
#include <set>
#include <unordered_set>
#include <cstdlib>
#include <cstdint>
using namespace std;

struct Point
{
    int x, y;
    bool operator==(const Point &o) const { return x == o.x && y == o.y; }
};
typedef vector<Point> Body;

const int DX[4] = {0, 0, -1, 1};
const int DY[4] = {-1, 1, 0, 0};
const char *NAMES[4] = {"UP", "DOWN", "LEFT", "RIGHT"};
const int PAD = 8;
const int FAR_AWAY = 1000000;

int width, height, W, H;
vector<char> wallMap;
vector<int> appleMap;
vector<int> blockUntil;

bool inArea(const Point &p)
{
    return p.x >= -PAD && p.x < width + PAD && p.y >= -PAD && p.y < height + PAD;
}
int cellOf(const Point &p) { return (p.y + PAD) * W + (p.x + PAD); }

bool isWall(const Point &p) { return inArea(p) && wallMap[cellOf(p)]; }
int appleAt(const Point &p) { return inArea(p) ? appleMap[cellOf(p)] : -1; }
bool isSnake(const Point &p, int depth) { return inArea(p) && depth < blockUntil[cellOf(p)]; }

enum Result
{
    OK,
    EAT,
    CRASH,
    FALL_OUT
};

Result simulate(const Body &body, int dir, int depth, Body &out)
{
    Point head = {body[0].x + DX[dir], body[0].y + DY[dir]};
    if (!inArea(head))
        return CRASH;
    int apple = appleAt(head);

    out.clear();
    out.push_back(head);
    int keep = (int)body.size() - (apple >= 0 ? 0 : 1);
    out.insert(out.end(), body.begin(), body.begin() + keep);

    if (isWall(head) || isSnake(head, depth))
        return CRASH;
    for (size_t i = 1; i < out.size(); i++)
        if (out[i] == head)
            return CRASH;

    while (true)
    {
        for (const Point &p : out)
        {
            Point below = {p.x, p.y + 1};
            int a = appleAt(below);
            if (isWall(below) || isSnake(below, depth) || (a >= 0 && a != apple))
                return apple >= 0 ? EAT : OK;
        }
        bool gone = true;
        for (Point &p : out)
        {
            p.y++;
            if (p.y < height + 1)
                gone = false;
        }
        if (gone)
            return FALL_OUT;
    }
}

bool backwards(const Body &b, int dir)
{
    return b.size() > 1 && b[0].x + DX[dir] == b[1].x && b[0].y + DY[dir] == b[1].y;
}

uint64_t hashBody(const Body &b)
{
    uint64_t h = 1469598103934665603ULL;
    for (const Point &p : b)
    {
        h ^= (uint64_t)((p.x + 100) * 1000 + (p.y + 100));
        h *= 1099511628211ULL;
    }
    return h;
}

struct Search
{
    vector<int> dist;
    vector<int> first;
    int depth[4];
};

Search explore(const Body &start, int apples, int maxNodes,
               chrono::steady_clock::time_point deadline)
{
    Search s;
    s.dist.assign(apples, FAR_AWAY);
    s.first.assign(apples, -1);
    for (int d = 0; d < 4; d++)
        s.depth[d] = 0;

    struct Node
    {
        Body body;
        int depth, first;
    };
    vector<Node> queue;
    queue.reserve(maxNodes + 4);
    queue.push_back({start, 0, -1});
    unordered_set<uint64_t> seen;
    seen.insert(hashBody(start));
    Body next;

    for (size_t i = 0; i < queue.size() && (int)queue.size() < maxNodes; i++)
    {
        if ((i & 63) == 0 && i > 0 && chrono::steady_clock::now() > deadline)
            break;
        for (int d = 0; d < 4; d++)
        {
            const Body &body = queue[i].body;
            if (backwards(body, d))
                continue;
            int depth = queue[i].depth + 1;
            int first = i == 0 ? d : queue[i].first;
            Result r = simulate(body, d, depth, next);
            if (r == CRASH || r == FALL_OUT)
                continue;
            if (!seen.insert(hashBody(next)).second)
                continue;
            s.depth[first] = max(s.depth[first], depth);
            if (r == EAT)
            {
                int a = appleAt({body[0].x + DX[d], body[0].y + DY[d]});
                if (depth < s.dist[a])
                {
                    s.dist[a] = depth;
                    s.first[a] = first;
                }
                s.depth[first] = 1000;
                continue;
            }
            queue.push_back({next, depth, first});
        }
    }
    return s;
}

Body parseBody(const string &text)
{
    Body body;
    stringstream ss(text);
    string token;
    while (getline(ss, token, ':'))
    {
        size_t comma = token.find(',');
        body.push_back({stoi(token.substr(0, comma)), stoi(token.substr(comma + 1))});
    }
    return body;
}

void buildBlocks(const map<int, Body> &bots, int self, const set<int> &eating)
{
    fill(blockUntil.begin(), blockUntil.end(), 0);
    for (const auto &[id, body] : bots)
    {
        if (id == self)
            continue;
        int len = (int)body.size() + (eating.count(id) ? 1 : 0);
        for (int i = 0; i < (int)body.size(); i++)
            if (inArea(body[i]))
                blockUntil[cellOf(body[i])] = max(blockUntil[cellOf(body[i])], len - i);
    }
}

struct Snake
{
    int id;
    bool mine;
    bool alive;
    Body body;
};

bool contains(const Body &b, const Point &p, size_t from = 0)
{
    for (size_t i = from; i < b.size(); i++)
        if (b[i] == p)
            return true;
    return false;
}

int playTurn(vector<Snake> &snakes, const vector<int> &dirs)
{
    vector<Point> eaten;
    for (size_t i = 0; i < snakes.size(); i++)
    {
        Body &b = snakes[i].body;
        Point head = {b[0].x + DX[dirs[i]], b[0].y + DY[dirs[i]]};
        if (appleAt(head) >= 0)
            eaten.push_back(head);
        else
            b.pop_back();
        b.insert(b.begin(), head);
    }
    vector<char> hit(snakes.size(), 0);
    for (size_t i = 0; i < snakes.size(); i++)
    {
        Point head = snakes[i].body[0];
        if (isWall(head))
            hit[i] = 1;
        for (size_t j = 0; j < snakes.size() && !hit[i]; j++)
            if (contains(snakes[j].body, head, i == j ? 1 : 0))
                hit[i] = 1;
    }
    for (size_t i = 0; i < snakes.size(); i++)
    {
        if (!hit[i])
            continue;
        if (snakes[i].body.size() <= 3)
            snakes[i].alive = false;
        else
            snakes[i].body.erase(snakes[i].body.begin());
    }

    auto apple = [&](const Point &p)
    {
        return appleAt(p) >= 0 && !contains(eaten, p);
    };
    while (true)
    {
        vector<char> grounded(snakes.size(), 0);
        bool changed = true;
        while (changed)
        {
            changed = false;
            for (size_t i = 0; i < snakes.size(); i++)
            {
                if (!snakes[i].alive || grounded[i])
                    continue;
                for (const Point &p : snakes[i].body)
                {
                    Point below = {p.x, p.y + 1};
                    bool support = isWall(below) || apple(below);
                    for (size_t j = 0; j < snakes.size() && !support; j++)
                        support = grounded[j] && contains(snakes[j].body, below);
                    if (support)
                    {
                        grounded[i] = 1;
                        changed = true;
                        break;
                    }
                }
            }
        }
        bool fell = false;
        for (size_t i = 0; i < snakes.size(); i++)
        {
            if (!snakes[i].alive || grounded[i])
                continue;
            fell = true;
            bool gone = true;
            for (Point &p : snakes[i].body)
            {
                p.y++;
                if (p.y < height + 1)
                    gone = false;
            }
            if (gone)
                snakes[i].alive = false;
        }
        if (!fell)
            break;
    }

    int score = 0;
    for (const Snake &s : snakes)
        if (s.alive)
            score += (s.mine ? 1 : -1) * (int)s.body.size();
    return score;
}

double territory(const vector<Snake> &snakes, const vector<Point> &apples)
{
    static vector<char> solid;
    static vector<int> air, dist, cells;
    solid = wallMap;
    vector<int> open;
    for (size_t a = 0; a < apples.size(); a++)
    {
        bool gone = false;
        for (const Snake &s : snakes)
            gone = gone || (s.alive && contains(s.body, apples[a]));
        if (!gone && inArea(apples[a]))
        {
            open.push_back((int)a);
            solid[cellOf(apples[a])] = 1;
        }
    }
    for (const Snake &s : snakes)
        if (s.alive)
            for (const Point &p : s.body)
                if (inArea(p))
                    solid[cellOf(p)] = 1;

    vector<int> best[2];
    best[0].assign(open.size(), FAR_AWAY);
    best[1].assign(open.size(), FAR_AWAY);
    const int step[4] = {-W, W, -1, 1};
    for (const Snake &s : snakes)
    {
        if (!s.alive || !inArea(s.body[0]))
            continue;
        air.assign(W * H, FAR_AWAY);
        dist.assign(W * H, FAR_AWAY);
        cells.clear();
        int start = cellOf(s.body[0]), reach = (int)s.body.size();
        air[start] = 0;
        dist[start] = 0;
        cells.push_back(start);
        vector<int> depth(1, 0), used(1, 0);
        for (size_t i = 0; i < cells.size(); i++)
        {
            int c = cells[i];
            for (int d = 0; d < 4; d++)
            {
                int next = c + step[d];
                if (next < W || next >= W * (H - 1) || next % W == 0 || next % W == W - 1)
                    continue;
                if (wallMap[next])
                    continue;
                bool apple = appleMap[next] >= 0;
                if (solid[next] && !apple)
                    continue;
                int a = solid[next + W] ? 0 : (d == 1 ? used[i] : used[i] + 1);
                if (a >= reach || a >= air[next])
                    continue;
                air[next] = a;
                if (dist[next] == FAR_AWAY)
                    dist[next] = depth[i] + 1;
                cells.push_back(next);
                depth.push_back(depth[i] + 1);
                used.push_back(a);
            }
        }
        int side = s.mine ? 0 : 1;
        for (size_t k = 0; k < open.size(); k++)
            best[side][k] = min(best[side][k], dist[cellOf(apples[open[k]])]);
    }
    double score = 0;
    for (size_t k = 0; k < open.size(); k++)
    {
        int a = best[0][k], b = best[1][k];
        if (a < b)
            score += 1.0 + 3.0 / (a + 1);
        else if (b < a)
            score -= 1.0 + 3.0 / (b + 1);
    }
    return score;
}

int main()
{
    int myIndex, perPlayer;
    cin >> myIndex >> width >> height;
    W = width + 2 * PAD;
    H = height + 2 * PAD;
    wallMap.assign(W * H, 0);
    appleMap.assign(W * H, -1);
    blockUntil.assign(W * H, 0);

    for (int y = 0; y < height; y++)
    {
        string row;
        cin >> row;
        for (int x = 0; x < width; x++)
            wallMap[cellOf({x, y})] = row[x] == '#';
    }
    cin >> perPlayer;
    vector<int> myIds(perPlayer), oppIds(perPlayer);
    for (int &id : myIds)
        cin >> id;
    for (int &id : oppIds)
        cin >> id;

    int appleCount;
    while (cin >> appleCount)
    {
        vector<Point> apples(appleCount);
        for (Point &p : apples)
            cin >> p.x >> p.y;
        int botCount;
        cin >> botCount;
        map<int, Body> bots;
        for (int i = 0; i < botCount; i++)
        {
            int id;
            string text;
            cin >> id >> text;
            bots[id] = parseBody(text);
        }
        auto begin = chrono::steady_clock::now();

        fill(appleMap.begin(), appleMap.end(), -1);
        for (int i = 0; i < appleCount; i++)
            if (inArea(apples[i]))
                appleMap[cellOf(apples[i])] = i;

        vector<int> mine, enemies;
        for (int id : myIds)
            if (bots.count(id))
                mine.push_back(id);
        for (int id : oppIds)
            if (bots.count(id))
                enemies.push_back(id);

        set<int> eating;

        vector<int> enemyDist(appleCount, FAR_AWAY);
        map<int, int> predicted;
        for (size_t i = 0; i < enemies.size(); i++)
        {
            buildBlocks(bots, enemies[i], eating);
            auto limit = begin + chrono::microseconds(10000 * (i + 1) / enemies.size());
            Search s = explore(bots[enemies[i]], appleCount, 1500, limit);
            int closest = FAR_AWAY;
            for (int a = 0; a < appleCount; a++)
            {
                enemyDist[a] = min(enemyDist[a], s.dist[a]);
                if (s.dist[a] < closest)
                {
                    closest = s.dist[a];
                    predicted[enemies[i]] = s.first[a];
                }
            }
        }

        map<int, Search> found;
        for (size_t i = 0; i < mine.size(); i++)
        {
            buildBlocks(bots, mine[i], eating);
            auto now = chrono::steady_clock::now();
            auto end = begin + chrono::milliseconds(35);
            auto limit = now + (end - now) / (int)(mine.size() - i);
            found[mine[i]] = explore(bots[mine[i]], appleCount, 20000, limit);
        }

        vector<tuple<int, int, int>> options;
        for (int id : mine)
            for (int a = 0; a < appleCount; a++)
                if (found[id].dist[a] < FAR_AWAY)
                {
                    int cost = found[id].dist[a] + (enemyDist[a] < found[id].dist[a] ? 8 : 0);
                    options.push_back({cost, id, a});
                }
        sort(options.begin(), options.end());
        map<int, int> target;
        vector<char> taken(appleCount, 0);
        for (auto [cost, id, a] : options)
            if (!target.count(id) && !taken[a])
            {
                target[id] = a;
                taken[a] = 1;
            }

        vector<Snake> snakes;
        for (int id : mine)
            snakes.push_back({id, true, true, bots[id]});
        for (int id : enemies)
            snakes.push_back({id, false, true, bots[id]});
        int n = (int)snakes.size(), m = (int)mine.size();

        vector<vector<pair<long, int>>> choices(n);
        for (int k = 0; k < n; k++)
        {
            const Body &body = snakes[k].body;
            int id = snakes[k].id;
            buildBlocks(bots, id, eating);
            Body next;
            vector<pair<long, int>> all, safe;
            for (int d = 0; d < 4; d++)
            {
                if (backwards(body, d))
                    continue;
                Result r = simulate(body, d, 1, next);
                long score = 0;
                if (snakes[k].mine)
                {
                    const Search &s = found[id];
                    int room = min((int)body.size() + 2, 10);
                    if (s.depth[d] < room)
                        score -= 2000 - 100 * s.depth[d];
                    auto it = target.find(id);
                    if (it != target.end() && s.first[it->second] == d)
                    {
                        score += 1000;
                    }
                    else if (!next.empty())
                    {
                        int best = width + height + 2 * PAD;
                        for (int a = 0; a < appleCount; a++)
                        {
                            if (taken[a] && !(it != target.end() && it->second == a))
                                continue;
                            best = min(best, abs(apples[a].x - next[0].x) + abs(apples[a].y - next[0].y));
                        }
                        score -= 5 * best;
                    }
                }
                else if (predicted.count(id) && predicted[id] == d)
                {
                    score = 1;
                }
                all.push_back({score, d});
                if (r == OK || r == EAT)
                    safe.push_back({score, d});
            }
            choices[k] = safe.empty() || snakes[k].mine ? all : safe;
            stable_sort(choices[k].begin(), choices[k].end(),
                        [](const pair<long, int> &a, const pair<long, int> &b)
                        { return a.first > b.first; });
        }

        int now = 0;
        for (const Snake &s : snakes)
            now += (s.mine ? 1 : -1) * (int)s.body.size();

        long myCombos = 1, theirCombos = 1;
        for (int k = 0; k < m; k++)
            myCombos *= (long)choices[k].size();
        for (int k = m; k < n; k++)
            theirCombos *= (long)choices[k].size();
        theirCombos = min(theirCombos, 81L);

        vector<int> dirs(n), bestDirs(n);
        for (int k = 0; k < n; k++)
            bestDirs[k] = choices[k][0].second;
        double bestValue = -1e18;
        auto deadline = begin + chrono::milliseconds(36);

        for (long a = 0; a < myCombos && chrono::steady_clock::now() < deadline; a++)
        {
            long code = a;
            double positional = 0;
            for (int k = 0; k < m; k++)
            {
                const auto &c = choices[k][code % choices[k].size()];
                code /= (long)choices[k].size();
                dirs[k] = c.second;
                positional += c.first;
            }
            double worst = 1e9, sum = 0, likely = 0, land = 0;
            long tried = 0;
            for (long b = 0; b < theirCombos; b++)
            {
                long other = b;
                for (int k = m; k < n; k++)
                {
                    dirs[k] = choices[k][other % choices[k].size()].second;
                    other /= (long)choices[k].size();
                }
                vector<Snake> copy = snakes;
                double delta = playTurn(copy, dirs) - now;
                if (b == 0)
                {
                    likely = delta;
                    land = 150 * territory(copy, apples);
                }
                worst = min(worst, delta);
                sum += delta;
                tried++;
                if ((b & 15) == 15 && chrono::steady_clock::now() > deadline)
                    break;
            }
            double value = land + positional + 1500 * (0.4 * likely + 0.3 * worst + 0.3 * sum / tried);
            if (value > bestValue)
            {
                bestValue = value;
                bestDirs = dirs;
            }
        }

        string out;
        for (int k = 0; k < m; k++)
            out += to_string(snakes[k].id) + " " + NAMES[bestDirs[k]] + ";";

        int marks = 0;
        for (auto [id, a] : target)
        {
            if (marks++ >= 4)
                break;
            out += "MARK " + to_string(apples[a].x) + " " + to_string(apples[a].y) + ";";
        }

        if (out.empty())
            out = "WAIT;";
        out.pop_back();
        cout << out << endl;
    }
}