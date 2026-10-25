#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    vector<long long> a(n + 1);
    long long total = 0;

    for (int i = 1; i <= n; i++) {
        cin >> a[i];
        total += a[i];
    }

    if (total % 2 != 0) {
        cout << -1 << "\n";
        return 0;
    }

    long long target = total / 2;
    long long cur = 0;

    for (int i = 1; i < n; i++) {
        cur += a[i];
        if (cur == target) {
            cout << i << "\n";
            return 0;
        }
    }

    cout << -1 << "\n";
    return 0;
}
