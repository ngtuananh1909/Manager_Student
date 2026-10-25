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
        int r;
        cin >> r;
        long long sum = 0;
        for (int i = 1; i <= r; i++) sum += a[i];
        cout << sum << "\n";
    }

    return 0;
}
