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

    for (int i = 1; i <= n; i++) {
        long long s = 0;
        for (int j = 1; j <= i; j++) s += a[j];
        cout << s << (i == n ? "" : " ");
    }
    cout << "\n";

    return 0;
}
