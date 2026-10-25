#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<int> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    while (q--) {
        int l, r;
        cin >> l >> r;
        bool allOne = true;
        for (int i = l; i <= r; i++) {
            if (a[i] != 1) {
                allOne = false;
                break;
            }
        }
        cout << (allOne ? "YES" : "NO") << "\n";
    }

    return 0;
}
