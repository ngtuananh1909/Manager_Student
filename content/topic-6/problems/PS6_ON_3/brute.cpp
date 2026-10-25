#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    vector<long long> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    for (int k = 1; k < n; k++) {
        long long s1 = 0, s2 = 0;
        for (int i = 1; i <= k; i++) s1 += a[i];
        for (int i = k + 1; i <= n; i++) s2 += a[i];
        if (s1 == s2) {
            cout << k << "\n";
            return 0;
        }
    }

    cout << -1 << "\n";
    return 0;
}
