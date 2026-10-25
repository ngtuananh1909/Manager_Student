#include <iostream>
#include <vector>
#include <map>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    long long k;
    if (!(cin >> n >> k)) return 0;

    map<long long, int> freq;
    freq[0] = 1;

    long long currentPref = 0;
    long long ans = 0;

    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        currentPref += x;

        long long target = currentPref - k;
        auto it = freq.find(target);
        if (it != freq.end()) {
            ans += it->second;
        }

        freq[currentPref]++;
    }

    cout << ans << "\n";
    return 0;
}
