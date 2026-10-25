#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    long long k;
    if (!(cin >> n >> k)) return 0;

    vector<long long> cnt(k, 0);
    cnt[0] = 1;

    long long currentPref = 0;
    long long ans = 0;

    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        currentPref += x;

        long long rem = ((currentPref % k) + k) % k;
        ans += cnt[rem];
        cnt[rem]++;
    }

    cout << ans << "\n";
    return 0;
}
