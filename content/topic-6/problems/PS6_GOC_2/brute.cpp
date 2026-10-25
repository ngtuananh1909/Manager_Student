#include <iostream>
#include <string>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    string s;
    cin >> s;

    while (q--) {
        char ch;
        int l, r;
        cin >> ch >> l >> r;
        int cnt = 0;
        for (int i = l - 1; i <= r - 1; i++) {
            if (s[i] == ch) cnt++;
        }
        cout << cnt << "\n";
    }

    return 0;
}
