#include <iostream>
#include <vector>
#include <set>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    set<long long> seen;
    seen.insert(0);

    long long pref = 0;
    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        pref += x;
        if (seen.find(pref) != seen.end()) {
            cout << "YES\n";
            return 0;
        }
        seen.insert(pref);
    }

    cout << "NO\n";
    return 0;
}
