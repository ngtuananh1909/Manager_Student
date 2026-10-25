#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, k;
    if (!(cin >> n >> k)) return 0;

    vector<long long> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    long long maxVal = -2e18;
    for (int i = 1; i <= n - k + 1; i++) {
        long long cur = 0;
        for (int j = i; j < i + k; j++) {
            cur += a[j];
        }
        if (cur > maxVal) maxVal = cur;
    }

    cout << maxVal << "\n";
    return 0;
}
