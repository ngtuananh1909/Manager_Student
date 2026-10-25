#include <iostream>
#include <vector>
#include <map>
#include <algorithm>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    map<int, int> first_idx;
    first_idx[0] = 0;

    int pref = 0;
    int maxLen = 0;

    for (int i = 1; i <= n; i++) {
        int x;
        cin >> x;
        pref += (x == 1 ? 1 : -1);

        auto it = first_idx.find(pref);
        if (it != first_idx.end()) {
            maxLen = max(maxLen, i - it->second);
        } else {
            first_idx[pref] = i;
        }
    }

    cout << maxLen << "\n";
    return 0;
}
