#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<long long> p1(n + 1, 0);
    vector<long long> p2(n + 1, 0);

    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        p1[i] = p1[i - 1] + x;
        p2[i] = p2[i - 1] + 1LL * i * x;
    }

    while (q--) {
        long long l, r;
        cin >> l >> r;
        long long sum2 = p2[r] - p2[l - 1];
        long long sum1 = p1[r] - p1[l - 1];
        long long ans = sum2 - (l - 1) * sum1;
        cout << ans << "\n";
    }

    return 0;
}
