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

    long long left_sum = 0;
    for (int i = 1; i <= n; i++) {
        long long right_sum = total - left_sum - a[i];
        if (left_sum == right_sum) {
            cout << i << "\n";
            return 0;
        }
        left_sum += a[i];
    }

    cout << -1 << "\n";
    return 0;
}
