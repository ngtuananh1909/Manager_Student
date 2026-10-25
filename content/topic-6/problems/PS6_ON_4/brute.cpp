#include <iostream>
#include <string>
#include <vector>

using namespace std;

bool isVowel(char c) {
    return c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u';
}

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    string s;
    cin >> s;

    while (q--) {
        int l, r;
        cin >> l >> r;
        int cnt = 0;
        for (int i = l - 1; i <= r - 1; i++) {
            if (isVowel(s[i])) cnt++;
        }
        cout << cnt << "\n";
    }

    return 0;
}
