#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    long long cur = 0;
    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        cur += x;
        cout << cur << (i == n ? "" : " ");
    }
    cout << "\n";

    return 0;
}
