#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<long long> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    while (q--) {
        long long l, r;
        cin >> l >> r;
        long long ans = 0;
        for (long long i = l; i <= r; i++) {
            ans += (i - l + 1) * a[i];
        }
        cout << ans << "\n";
    }

    return 0;
}
