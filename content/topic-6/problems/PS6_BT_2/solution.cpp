#include <iostream>
#include <vector>
#include <algorithm>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, k;
    if (!(cin >> n >> k)) return 0;

    vector<long long> pref(n + 1, 0);
    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        pref[i] = pref[i - 1] + x;
    }

    long long maxVal = -2e18; // Khởi tạo âm vô cùng
    for (int i = k; i <= n; i++) {
        long long cur = pref[i] - pref[i - k];
        if (cur > maxVal) maxVal = cur;
    }

    cout << maxVal << "\n";
    return 0;
}
