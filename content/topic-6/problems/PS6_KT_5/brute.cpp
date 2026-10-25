#include <iostream>
#include <vector>
#include <algorithm>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    vector<int> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    int maxLen = 0;
    for (int i = 1; i <= n; i++) {
        int c0 = 0, c1 = 0;
        for (int j = i; j <= n; j++) {
            if (a[j] == 0) c0++;
            else c1++;
            if (c0 == c1) {
                maxLen = max(maxLen, j - i + 1);
            }
        }
    }

    cout << maxLen << "\n";
    return 0;
}
