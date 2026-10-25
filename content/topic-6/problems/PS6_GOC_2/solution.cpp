#include <iostream>
#include <string>
#include <vector>

using namespace std;

int pref[26][200005];

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    string s;
    cin >> s;

    for (int i = 1; i <= n; i++) {
        for (int c = 0; c < 26; c++) {
            pref[c][i] = pref[c][i - 1];
        }
        int charIdx = s[i - 1] - 'a';
        pref[charIdx][i]++;
    }

    while (q--) {
        char ch;
        int l, r;
        cin >> ch >> l >> r;
        int c = ch - 'a';
        cout << pref[c][r] - pref[c][l - 1] << "\n";
    }

    return 0;
}
