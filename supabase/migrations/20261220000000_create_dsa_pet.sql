-- DSA Tamagotchi: Authoritative problem catalog, user-owned pet state, and idempotent XP ledger.
-- Direct client writes are revoked; mutations flow strictly through authenticated,
-- advisory-locked security definer RPCs backed by user_progress and dsa_problem_catalog.

-- =============================================
-- 0. AUTHORITATIVE PROBLEM CATALOG
-- =============================================

create table public.dsa_problem_catalog (
    problem_id text primary key
        check (
            btrim(
                problem_id,
                U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'
            ) <> ''
        )
);

alter table public.dsa_problem_catalog
enable row level security;

revoke all on table public.dsa_problem_catalog
from public, anon, authenticated;

-- Canonical problem IDs synced with src/data/problems.ts (UNIQUE_PROBLEM_IDS).
-- Kept server/migration-managed so authenticated clients can never supply fabricated IDs.
insert into public.dsa_problem_catalog (problem_id)
values
    ('01-matrix'),
    ('132-pattern'),
    ('3sum'),
    ('3sum-closest'),
    ('3sum-smaller'),
    ('4sum'),
    ('4sum-ii'),
    ('accounts-merge'),
    ('add-digits'),
    ('add-two-numbers'),
    ('add-two-numbers-ii'),
    ('all-nodes-distance-k-in-binary-tree'),
    ('all-oone-data-structure'),
    ('all-paths-from-source-to-target'),
    ('as-far-from-land-as-possible'),
    ('assign-cookies'),
    ('assign-cookies-greedy'),
    ('asteroid-collision'),
    ('backspace-string-compare'),
    ('backspace-string-compare-sq'),
    ('balanced-binary-tree'),
    ('baseball-game'),
    ('basic-calculator'),
    ('basic-calculator-ii'),
    ('best-time-to-buy-and-sell-stock'),
    ('best-time-to-buy-and-sell-stock-ii'),
    ('best-time-to-buy-and-sell-stock-ii-greedy'),
    ('best-time-to-buy-and-sell-stock-iii'),
    ('best-time-to-buy-and-sell-stock-iv'),
    ('best-time-to-buy-and-sell-stock-with-cooldown'),
    ('best-time-to-buy-and-sell-stock-with-transaction-fee'),
    ('binary-number-with-alternating-bits'),
    ('binary-search'),
    ('binary-subarrays-with-sum'),
    ('binary-tree-inorder-traversal'),
    ('binary-tree-level-order-traversal'),
    ('binary-tree-maximum-path-sum'),
    ('binary-tree-paths'),
    ('binary-tree-postorder-traversal'),
    ('binary-tree-preorder-traversal'),
    ('binary-tree-right-side-view'),
    ('binary-tree-zigzag-level-order-traversal'),
    ('bitwise-and-of-numbers-range'),
    ('boats-to-save-people'),
    ('boats-to-save-people-greedy'),
    ('brick-wall'),
    ('burst-balloons'),
    ('bus-routes'),
    ('camelcase-matching'),
    ('can-place-flowers'),
    ('candy'),
    ('capacity-to-ship-packages-within-d-days'),
    ('car-fleet'),
    ('car-pooling'),
    ('cheapest-flights-within-k-stops'),
    ('check-if-two-string-arrays-are-equivalent'),
    ('cherry-pickup'),
    ('cherry-pickup-ii'),
    ('climbing-stairs'),
    ('clone-graph'),
    ('coin-change'),
    ('coin-change-ii'),
    ('combination-sum-bt'),
    ('combination-sum-ii-bt'),
    ('combination-sum-iv'),
    ('combinations-bt'),
    ('complement-of-base-10-integer'),
    ('concatenated-words'),
    ('constrained-subsequence-sum'),
    ('construct-binary-tree-from-inorder-and-postorder-traversal'),
    ('construct-binary-tree-from-preorder-and-inorder-traversal'),
    ('container-with-most-water'),
    ('contains-duplicate'),
    ('contains-duplicate-ii'),
    ('contiguous-array'),
    ('continuous-subarray-sum'),
    ('convert-sorted-array-to-binary-search-tree'),
    ('copy-list-with-random-pointer'),
    ('corporate-flight-bookings'),
    ('count-and-say'),
    ('count-different-palindromic-subsequences'),
    ('count-negative-numbers-in-a-sorted-matrix'),
    ('count-nodes-equal-to-average-of-subtree'),
    ('count-number-of-nice-subarrays'),
    ('count-of-integers'),
    ('count-of-range-sum'),
    ('count-of-range-sum-seg'),
    ('count-of-smaller-numbers-after-self'),
    ('count-of-smaller-numbers-after-self-seg'),
    ('count-primes'),
    ('count-subtrees-with-max-distance-between-cities'),
    ('counting-bits'),
    ('course-schedule'),
    ('course-schedule-ii'),
    ('course-schedule-iii'),
    ('course-schedule-iii-greedy'),
    ('create-maximum-number'),
    ('critical-connections-in-a-network'),
    ('custom-sort-string'),
    ('daily-temperatures'),
    ('decode-string'),
    ('decode-ways'),
    ('defanging-an-ip-address'),
    ('delete-node-in-a-bst'),
    ('delete-node-in-a-linked-list'),
    ('delete-operation-for-two-strings'),
    ('design-add-and-search-words-data-structure'),
    ('design-circular-queue'),
    ('design-hashmap'),
    ('design-hashset'),
    ('design-linked-list'),
    ('design-twitter'),
    ('diagonal-traverse'),
    ('diameter-of-binary-tree'),
    ('distinct-echo-substrings'),
    ('distinct-subsequences'),
    ('distribute-coins-in-binary-tree'),
    ('divide-chocolate'),
    ('divide-two-integers'),
    ('dungeon-game'),
    ('edit-distance'),
    ('employee-free-time'),
    ('employee-importance'),
    ('evaluate-division'),
    ('evaluate-reverse-polish-notation'),
    ('excel-sheet-column-number'),
    ('expression-add-operators'),
    ('extra-characters-in-a-string'),
    ('factorial-trailing-zeroes'),
    ('falling-squares'),
    ('fibonacci-number'),
    ('fibonacci-number-rec'),
    ('find-all-anagrams-in-a-string'),
    ('find-all-numbers-disappeared-in-an-array'),
    ('find-eventual-safe-states'),
    ('find-first-and-last-position-of-element-in-sorted-array'),
    ('find-if-path-exists-in-graph'),
    ('find-k-closest-elements'),
    ('find-k-pairs-with-smallest-sums'),
    ('find-k-th-smallest-pair-distance'),
    ('find-median-from-data-stream'),
    ('find-minimum-in-rotated-sorted-array'),
    ('find-minimum-in-rotated-sorted-array-ii'),
    ('find-peak-element'),
    ('find-pivot-index'),
    ('find-the-city-with-the-smallest-number-of-neighbors-at-a-threshold-distance'),
    ('find-the-difference'),
    ('find-the-duplicate-number'),
    ('find-the-index-of-the-first-occurrence-in-a-string'),
    ('find-the-shortest-superstring'),
    ('find-the-town-judge'),
    ('first-bad-version'),
    ('first-missing-positive'),
    ('first-unique-character-in-a-string'),
    ('fizz-buzz'),
    ('flatten-a-multilevel-doubly-linked-list'),
    ('flatten-binary-tree-to-linked-list'),
    ('flatten-nested-list-iterator'),
    ('flipping-an-image'),
    ('flood-fill'),
    ('fraction-to-recurring-decimal'),
    ('frog-jump'),
    ('fruit-into-baskets'),
    ('furthest-building-you-can-reach'),
    ('game-of-life'),
    ('gas-station'),
    ('generate-parentheses'),
    ('gfg-01-knapsack'),
    ('gfg-add-two-numbers-represented-by-linked-lists'),
    ('gfg-aggressive-cows'),
    ('gfg-alien-dictionary'),
    ('gfg-allocate-minimum-pages'),
    ('gfg-anagram-palindrome'),
    ('gfg-articulation-point'),
    ('gfg-bellman-ford'),
    ('gfg-bfs'),
    ('gfg-binary-search-basic'),
    ('gfg-bipartite'),
    ('gfg-bottom-view'),
    ('gfg-boundary-traversal'),
    ('gfg-bubble-sort'),
    ('gfg-check-for-bst'),
    ('gfg-circular-tour'),
    ('gfg-count-distinct-elements-window'),
    ('gfg-count-distinct-substrings-trie'),
    ('gfg-count-inversions'),
    ('gfg-count-inversions-fenwick'),
    ('gfg-count-occurrences-anagrams'),
    ('gfg-counting-sort'),
    ('gfg-cryptarithmetic-puzzle'),
    ('gfg-cycle-directed'),
    ('gfg-cycle-undirected'),
    ('gfg-detect-loop-in-linked-list'),
    ('gfg-determine-if-two-trees-are-identical'),
    ('gfg-dfs'),
    ('gfg-diameter-of-a-binary-tree'),
    ('gfg-dijkstra'),
    ('gfg-disjoint-set-union'),
    ('gfg-distinct-islands'),
    ('gfg-equilibrium-point'),
    ('gfg-euler-totient'),
    ('gfg-finding-middle-element-in-a-linked-list'),
    ('gfg-first-negative-in-window'),
    ('gfg-floor-in-a-sorted-array'),
    ('gfg-floyd-warshall'),
    ('gfg-fractional-knapsack'),
    ('gfg-gcd-lcm'),
    ('gfg-get-minimum-element-from-stack'),
    ('gfg-heap-sort'),
    ('gfg-height-of-binary-tree'),
    ('gfg-implement-kmp'),
    ('gfg-insertion-sort'),
    ('gfg-intersection-point-in-y-shapped-linked-lists'),
    ('gfg-job-sequencing-problem'),
    ('gfg-kadanes-algorithm'),
    ('gfg-knights-tour'),
    ('gfg-kosaraju'),
    ('gfg-kth-element-of-two-arrays'),
    ('gfg-kth-smallest-element'),
    ('gfg-largest-subarray-with-zero-sum'),
    ('gfg-leaders-in-an-array'),
    ('gfg-left-view-of-binary-tree'),
    ('gfg-longest-bitonic'),
    ('gfg-longest-common-substring'),
    ('gfg-lowest-common-ancestor-in-a-binary-tree'),
    ('gfg-m-coloring-problem'),
    ('gfg-matrix-chain'),
    ('gfg-max-sum-subarray-k'),
    ('gfg-maximum-sum-increasing-subsequence'),
    ('gfg-median-in-a-stream'),
    ('gfg-merge-k-sorted-arrays'),
    ('gfg-merge-sort'),
    ('gfg-merge-two-sorted-linked-lists'),
    ('gfg-minimum-number-of-coins'),
    ('gfg-minimum-platforms'),
    ('gfg-minimum-spanning-tree'),
    ('gfg-missing-number-in-array'),
    ('gfg-modular-exponentiation'),
    ('gfg-n-meetings-in-one-room'),
    ('gfg-n-queen-problem'),
    ('gfg-negative-weight-cycle'),
    ('gfg-next-greater-element'),
    ('gfg-number-of-distinct-substrings'),
    ('gfg-number-of-occurrence'),
    ('gfg-parenthesis-checker'),
    ('gfg-peak-element'),
    ('gfg-power-of-2'),
    ('gfg-prefix-sum-array'),
    ('gfg-queue-using-two-stacks'),
    ('gfg-quick-sort'),
    ('gfg-rabin-karp'),
    ('gfg-range-minimum-query'),
    ('gfg-range-update-range-query'),
    ('gfg-rat-in-a-maze'),
    ('gfg-rearrange-characters'),
    ('gfg-remove-loop-in-linked-list'),
    ('gfg-reverse-a-linked-list'),
    ('gfg-rod-cutting'),
    ('gfg-rotten-oranges'),
    ('gfg-search-in-a-rotated-array'),
    ('gfg-selection-sort'),
    ('gfg-set-bits'),
    ('gfg-shortest-path-undirected'),
    ('gfg-sieve'),
    ('gfg-sort-an-array-of-0s-1s-and-2s'),
    ('gfg-stack-using-two-queues'),
    ('gfg-stock-span-problem'),
    ('gfg-subarray-with-given-sum'),
    ('gfg-subset-sum'),
    ('gfg-tarjan-sccs'),
    ('gfg-top-view'),
    ('gfg-topo-sort'),
    ('gfg-trapping-rain-water'),
    ('gfg-triplet-sum-in-array'),
    ('gfg-tsp'),
    ('gfg-z-algorithm'),
    ('graph-valid-tree'),
    ('gray-code'),
    ('group-anagrams'),
    ('guess-number-higher-or-lower'),
    ('h-index'),
    ('hamming-distance'),
    ('happy-number'),
    ('height-checker'),
    ('house-robber'),
    ('house-robber-ii'),
    ('house-robber-iii'),
    ('implement-queue-using-stacks'),
    ('implement-stack-using-queues'),
    ('implement-trie-ii-prefix-tree'),
    ('implement-trie-prefix-tree'),
    ('insert-interval'),
    ('insert-into-a-binary-search-tree'),
    ('integer-to-roman'),
    ('interleaving-string'),
    ('intersection-of-two-arrays-ii'),
    ('intersection-of-two-linked-lists'),
    ('invert-binary-tree'),
    ('ipo'),
    ('is-graph-bipartite'),
    ('is-subsequence'),
    ('island-perimeter'),
    ('isomorphic-strings'),
    ('jewels-and-stones'),
    ('jump-game'),
    ('jump-game-ii'),
    ('k-closest-points-to-origin'),
    ('k-closest-points-to-origin-heap'),
    ('keys-and-rooms'),
    ('koko-eating-bananas'),
    ('kth-largest-element-in-a-stream'),
    ('kth-largest-element-in-an-array'),
    ('kth-largest-element-in-an-array-heap'),
    ('kth-smallest-element-in-a-bst'),
    ('kth-smallest-element-in-a-sorted-matrix'),
    ('kth-smallest-element-in-a-sorted-matrix-bs'),
    ('kth-smallest-element-in-a-sorted-matrix-mat'),
    ('kth-smallest-instructions'),
    ('largest-number'),
    ('largest-number-math'),
    ('largest-rectangle-in-histogram'),
    ('last-stone-weight'),
    ('last-stone-weight-ii'),
    ('lemonade-change'),
    ('letter-case-permutation'),
    ('letter-combinations-of-a-phone-number'),
    ('lfu-cache'),
    ('linked-list-cycle'),
    ('linked-list-cycle-ii'),
    ('longest-common-prefix'),
    ('longest-common-subsequence'),
    ('longest-continuous-subarray-with-absolute-diff-less-than-or-equal-to-limit'),
    ('longest-duplicate-substring'),
    ('longest-happy-prefix'),
    ('longest-increasing-path-in-a-matrix'),
    ('longest-increasing-path-in-a-matrix-mat'),
    ('longest-increasing-subsequence'),
    ('longest-increasing-subsequence-ii'),
    ('longest-palindromic-subsequence'),
    ('longest-palindromic-substring'),
    ('longest-palindromic-substring-manacher'),
    ('longest-path-with-different-adjacent-characters'),
    ('longest-repeating-character-replacement'),
    ('longest-substring-without-repeating-characters'),
    ('longest-valid-parentheses'),
    ('longest-word-in-dictionary'),
    ('lowest-common-ancestor-of-a-binary-search-tree'),
    ('lowest-common-ancestor-of-a-binary-tree'),
    ('lru-cache'),
    ('magnetic-force-between-two-balls'),
    ('majority-element'),
    ('making-a-large-island'),
    ('making-a-large-island-mat'),
    ('map-sum-pairs'),
    ('matchsticks-to-square'),
    ('matrix-block-sum'),
    ('max-area-of-island'),
    ('max-consecutive-ones-iii'),
    ('maximal-rectangle-mat'),
    ('maximal-rectangle-sq'),
    ('maximal-square'),
    ('maximum-average-subarray-i'),
    ('maximum-depth-of-binary-tree'),
    ('maximum-erasure-value'),
    ('maximum-frequency-stack'),
    ('maximum-gap'),
    ('maximum-length-of-pair-chain'),
    ('maximum-number-of-events-that-can-be-attended'),
    ('maximum-number-of-removable-characters'),
    ('maximum-performance-of-a-team'),
    ('maximum-points-you-can-obtain-from-cards'),
    ('maximum-product-subarray'),
    ('maximum-side-length-of-a-square-with-sum-less-than-or-equal-to-threshold'),
    ('maximum-size-subarray-sum-equals-k'),
    ('maximum-students-taking-exam'),
    ('maximum-subarray'),
    ('maximum-sum-of-two-non-overlapping-subarrays'),
    ('maximum-sum-queries'),
    ('maximum-units-on-a-truck'),
    ('maximum-xor-of-two-numbers-in-an-array-bit'),
    ('maximum-xor-of-two-numbers-in-an-array-trie'),
    ('maximum-xor-with-an-element-from-array-bit'),
    ('maximum-xor-with-an-element-from-array-trie'),
    ('median-of-two-sorted-arrays'),
    ('meeting-rooms'),
    ('meeting-rooms-ii'),
    ('meeting-rooms-ii-heap'),
    ('merge-intervals'),
    ('merge-k-sorted-lists'),
    ('merge-k-sorted-lists-heap'),
    ('merge-sorted-array'),
    ('merge-two-sorted-lists'),
    ('middle-of-the-linked-list'),
    ('min-cost-climbing-stairs'),
    ('min-cost-to-connect-all-points'),
    ('min-stack'),
    ('minimize-max-distance-to-gas-station'),
    ('minimum-add-to-make-parentheses-valid'),
    ('minimum-cost-for-tickets'),
    ('minimum-cost-to-connect-sticks'),
    ('minimum-cost-to-connect-two-groups-of-points'),
    ('minimum-cost-to-hire-k-workers'),
    ('minimum-cost-to-hire-k-workers-greedy'),
    ('minimum-cost-to-hire-k-workers-heap'),
    ('minimum-cost-to-make-at-least-one-valid-path-in-a-grid'),
    ('minimum-cost-to-merge-stones'),
    ('minimum-deletions-to-make-character-frequencies-unique'),
    ('minimum-flips-to-make-a-or-b-equal-to-c'),
    ('minimum-height-trees'),
    ('minimum-insertion-steps-to-make-a-string-palindrome'),
    ('minimum-number-of-arrows-to-burst-balloons'),
    ('minimum-number-of-arrows-to-burst-balloons-greedy'),
    ('minimum-number-of-days-to-make-m-bouquets'),
    ('minimum-number-of-refueling-stops'),
    ('minimum-number-of-taps-to-open-to-water-a-garden'),
    ('minimum-operations-to-reduce-x-to-zero'),
    ('minimum-path-sum'),
    ('minimum-size-subarray-sum'),
    ('minimum-window-substring'),
    ('minimum-xor-sum-of-two-arrays'),
    ('missing-number'),
    ('move-zeroes'),
    ('my-calendar-i'),
    ('my-calendar-ii'),
    ('my-calendar-iii'),
    ('n-queens'),
    ('n-queens-ii'),
    ('network-delay-time'),
    ('next-greater-element-i'),
    ('next-greater-element-ii'),
    ('next-permutation'),
    ('non-negative-integers-without-consecutive-ones'),
    ('non-overlapping-intervals'),
    ('non-overlapping-intervals-greedy'),
    ('nth-digit'),
    ('number-of-1-bits'),
    ('number-of-atoms'),
    ('number-of-boomerangs'),
    ('number-of-connected-components-in-an-undirected-graph'),
    ('number-of-digit-one'),
    ('number-of-enclaves'),
    ('number-of-islands'),
    ('number-of-islands-ii'),
    ('number-of-longest-increasing-subsequence'),
    ('number-of-longest-increasing-subsequence-seg'),
    ('number-of-operations-to-make-network-connected'),
    ('number-of-provinces'),
    ('number-of-submatrices-that-sum-to-target'),
    ('number-of-submatrices-that-sum-to-target-mat'),
    ('number-of-substrings-containing-all-three-characters'),
    ('number-of-visible-people-in-a-queue'),
    ('number-of-ways-to-arrive-at-destination'),
    ('number-of-ways-to-wear-different-hats-to-each-other'),
    ('numbers-at-most-n-given-digit-set'),
    ('odd-even-linked-list'),
    ('ones-and-zeroes'),
    ('online-stock-span'),
    ('open-the-lock'),
    ('optimal-partition-of-string'),
    ('out-of-boundary-paths'),
    ('pacific-atlantic-water-flow'),
    ('palindrome-linked-list'),
    ('palindrome-number'),
    ('palindrome-pairs'),
    ('palindrome-partitioning-bt'),
    ('palindrome-partitioning-ii'),
    ('palindromic-substrings'),
    ('palindromic-substrings-manacher'),
    ('partition-array-into-two-arrays-to-minimize-sum-difference'),
    ('partition-equal-subset-sum'),
    ('partition-labels'),
    ('partition-labels-greedy'),
    ('partition-list'),
    ('partition-to-k-equal-sum-subsets'),
    ('partition-to-k-equal-sum-subsets-bt'),
    ('path-sum'),
    ('path-sum-ii'),
    ('path-sum-iii'),
    ('path-with-minimum-effort'),
    ('perfect-squares'),
    ('permutation-in-string'),
    ('permutations-bt'),
    ('permutations-ii-bt'),
    ('power-of-three'),
    ('power-of-two'),
    ('powx-n'),
    ('predict-the-winner'),
    ('prefix-and-suffix-search'),
    ('process-tasks-using-servers'),
    ('product-of-array-except-self'),
    ('queue-reconstruction-by-height'),
    ('range-addition'),
    ('range-sum-query-2d-immutable'),
    ('range-sum-query-2d-mutable'),
    ('range-sum-query-immutable'),
    ('range-sum-query-mutable'),
    ('ransom-note'),
    ('rectangle-area-ii'),
    ('redundant-connection'),
    ('regular-expression-matching'),
    ('relative-ranks'),
    ('relative-sort-array'),
    ('remove-all-adjacent-duplicates-in-string'),
    ('remove-duplicate-letters'),
    ('remove-duplicates-from-sorted-array'),
    ('remove-duplicates-from-sorted-list'),
    ('remove-element'),
    ('remove-invalid-parentheses'),
    ('remove-k-digits'),
    ('remove-nth-node-from-end-of-list'),
    ('reorder-list'),
    ('reorder-routes-to-make-all-paths-lead-to-the-city-zero'),
    ('reorganize-string'),
    ('repeated-dna-sequences'),
    ('repeated-substring-pattern'),
    ('replace-words'),
    ('reshape-the-matrix'),
    ('restore-ip-addresses'),
    ('reverse-bits'),
    ('reverse-integer'),
    ('reverse-linked-list'),
    ('reverse-linked-list-ii'),
    ('reverse-nodes-in-k-group'),
    ('reverse-pairs'),
    ('reverse-pairs-seg'),
    ('reverse-string'),
    ('reverse-string-rec'),
    ('reverse-words-in-a-string'),
    ('reverse-words-in-a-string-iii'),
    ('roadmap-atcoder-dp-contest'),
    ('roadmap-cses-building-roads'),
    ('roadmap-cses-building-teams'),
    ('roadmap-cses-coin-collector'),
    ('roadmap-cses-counting-rooms'),
    ('roadmap-cses-course-schedule'),
    ('roadmap-cses-cycle-finding'),
    ('roadmap-cses-distinct-routes'),
    ('roadmap-cses-download-speed'),
    ('roadmap-cses-dynamic-range-minimum-queries'),
    ('roadmap-cses-dynamic-range-sum-queries'),
    ('roadmap-cses-flight-discount'),
    ('roadmap-cses-flight-routes'),
    ('roadmap-cses-flight-routes-check'),
    ('roadmap-cses-forest-queries'),
    ('roadmap-cses-game-routes'),
    ('roadmap-cses-giant-pizza'),
    ('roadmap-cses-hamiltonian-flights'),
    ('roadmap-cses-high-score'),
    ('roadmap-cses-hotel-queries'),
    ('roadmap-cses-investigation'),
    ('roadmap-cses-labyrinth'),
    ('roadmap-cses-list-removals'),
    ('roadmap-cses-longest-flight-route'),
    ('roadmap-cses-mail-delivery'),
    ('roadmap-cses-message-route'),
    ('roadmap-cses-monsters'),
    ('roadmap-cses-planets-and-kingdoms'),
    ('roadmap-cses-police-chase'),
    ('roadmap-cses-range-update-queries'),
    ('roadmap-cses-range-xor-queries'),
    ('roadmap-cses-road-construction'),
    ('roadmap-cses-road-reparation'),
    ('roadmap-cses-round-trip'),
    ('roadmap-cses-round-trip-ii'),
    ('roadmap-cses-salary-queries'),
    ('roadmap-cses-school-dance'),
    ('roadmap-cses-shortest-routes-i'),
    ('roadmap-cses-shortest-routes-ii'),
    ('roadmap-cses-static-range-minimum-queries'),
    ('roadmap-cses-static-range-sum-queries'),
    ('roadmap-cses-teleporters-path'),
    ('roadmap-lc-average-of-levels-in-binary-tree'),
    ('roadmap-lc-bag-of-tokens'),
    ('roadmap-lc-balance-a-binary-search-tree'),
    ('roadmap-lc-binary-search-tree-iterator'),
    ('roadmap-lc-binary-search-tree-to-greater-sum-tree'),
    ('roadmap-lc-binary-tree-cameras'),
    ('roadmap-lc-binary-tree-level-order-traversal-ii'),
    ('roadmap-lc-checking-existence-of-edge-length-limited-paths'),
    ('roadmap-lc-circular-permutation-in-binary-representation'),
    ('roadmap-lc-combination-sum-iii'),
    ('roadmap-lc-compare-version-numbers'),
    ('roadmap-lc-consecutive-numbers-sum'),
    ('roadmap-lc-construct-binary-search-tree-from-preorder-traversal'),
    ('roadmap-lc-construct-binary-tree-from-preorder-and-postorder-traversal'),
    ('roadmap-lc-construct-string-from-binary-tree'),
    ('roadmap-lc-count-good-nodes-in-binary-tree'),
    ('roadmap-lc-count-number-of-possible-root-nodes'),
    ('roadmap-lc-count-sub-islands'),
    ('roadmap-lc-count-subarrays-with-score-less-than-k'),
    ('roadmap-lc-course-schedule-iv'),
    ('roadmap-lc-cracking-the-safe'),
    ('roadmap-lc-create-binary-tree-from-descriptions'),
    ('roadmap-lc-design-graph-with-shortest-path-calculator'),
    ('roadmap-lc-divide-intervals-into-minimum-number-of-groups'),
    ('roadmap-lc-find-all-possible-recipes-from-given-supplies'),
    ('roadmap-lc-find-critical-and-pseudo-critical-edges-in-minimum-spanning-tree'),
    ('roadmap-lc-find-duplicate-subtrees'),
    ('roadmap-lc-find-in-mountain-array'),
    ('roadmap-lc-find-largest-value-in-each-tree-row'),
    ('roadmap-lc-find-mode-in-binary-search-tree'),
    ('roadmap-lc-find-smallest-letter-greater-than-target'),
    ('roadmap-lc-find-the-highest-altitude'),
    ('roadmap-lc-form-largest-integer-with-digits-that-add-up-to-target'),
    ('roadmap-lc-graph-connectivity-with-threshold'),
    ('roadmap-lc-grumpy-bookstore-owner'),
    ('roadmap-lc-height-of-binary-tree-after-subtree-removal-queries'),
    ('roadmap-lc-house-robber-iv'),
    ('roadmap-lc-image-overlap'),
    ('roadmap-lc-insert-delete-getrandom-o1'),
    ('roadmap-lc-integer-break'),
    ('roadmap-lc-intersection-of-two-arrays'),
    ('roadmap-lc-interval-list-intersections'),
    ('roadmap-lc-jump-game-vi'),
    ('roadmap-lc-k-radius-subarray-averages'),
    ('roadmap-lc-kth-missing-positive-number'),
    ('roadmap-lc-largest-color-value-in-a-directed-graph'),
    ('roadmap-lc-largest-component-size-by-common-factor'),
    ('roadmap-lc-length-of-longest-subarray-with-at-most-k-frequency'),
    ('roadmap-lc-longest-arithmetic-subsequence'),
    ('roadmap-lc-longest-consecutive-sequence'),
    ('roadmap-lc-longest-cycle-in-a-graph'),
    ('roadmap-lc-longest-univalue-path'),
    ('roadmap-lc-longest-zigzag-path-in-a-binary-tree'),
    ('roadmap-lc-lowest-common-ancestor-of-deepest-leaves'),
    ('roadmap-lc-max-points-on-a-line'),
    ('roadmap-lc-maximum-candies-allocated-to-k-children'),
    ('roadmap-lc-maximum-depth-of-n-ary-tree'),
    ('roadmap-lc-maximum-difference-between-node-and-ancestor'),
    ('roadmap-lc-maximum-employees-to-be-invited-to-a-meeting'),
    ('roadmap-lc-maximum-number-of-alloys'),
    ('roadmap-lc-maximum-number-of-k-divisible-components'),
    ('roadmap-lc-maximum-number-of-vowels-in-a-substring-of-given-length'),
    ('roadmap-lc-maximum-score-after-applying-operations-on-a-tree'),
    ('roadmap-lc-maximum-score-from-removing-substrings'),
    ('roadmap-lc-maximum-sum-bst-in-binary-tree'),
    ('roadmap-lc-maximum-sum-of-distinct-subarrays-with-length-k'),
    ('roadmap-lc-merge-two-binary-trees'),
    ('roadmap-lc-minimize-malware-spread'),
    ('roadmap-lc-minimize-malware-spread-ii'),
    ('roadmap-lc-minimum-absolute-difference-in-bst'),
    ('roadmap-lc-minimum-cost-to-convert-string-i'),
    ('roadmap-lc-minimum-cost-to-reach-destination-in-time'),
    ('roadmap-lc-minimum-depth-of-binary-tree'),
    ('roadmap-lc-minimum-falling-path-sum'),
    ('roadmap-lc-minimum-genetic-mutation'),
    ('roadmap-lc-minimum-interval-to-include-each-query'),
    ('roadmap-lc-minimum-number-of-days-to-disconnect-island'),
    ('roadmap-lc-minimum-number-of-vertices-to-reach-all-nodes'),
    ('roadmap-lc-minimum-score-triangulation-of-polygon'),
    ('roadmap-lc-minimum-time-to-complete-trips'),
    ('roadmap-lc-minimum-weighted-subgraph-with-the-required-paths'),
    ('roadmap-lc-modify-graph-edge-weights'),
    ('roadmap-lc-most-stones-removed-with-same-row-or-column'),
    ('roadmap-lc-n-ary-tree-level-order-traversal'),
    ('roadmap-lc-n-ary-tree-postorder-traversal'),
    ('roadmap-lc-n-ary-tree-preorder-traversal'),
    ('roadmap-lc-nearest-exit-from-entrance-in-maze'),
    ('roadmap-lc-non-decreasing-subsequences'),
    ('roadmap-lc-nth-magical-number'),
    ('roadmap-lc-number-of-closed-islands'),
    ('roadmap-lc-number-of-good-leaf-nodes-pairs'),
    ('roadmap-lc-number-of-restricted-paths-from-first-to-last-node'),
    ('roadmap-lc-number-of-sub-arrays-of-size-k-and-average-greater-than-or-equal-to-threshold'),
    ('roadmap-lc-number-of-subsequences-that-satisfy-the-given-sum-condition'),
    ('roadmap-lc-optimize-water-distribution-in-a-village'),
    ('roadmap-lc-parallel-courses-iii'),
    ('roadmap-lc-partition-array-for-maximum-sum'),
    ('roadmap-lc-path-with-maximum-probability'),
    ('roadmap-lc-peak-index-in-a-mountain-array'),
    ('roadmap-lc-possible-bipartition'),
    ('roadmap-lc-profitable-schemes'),
    ('roadmap-lc-range-module'),
    ('roadmap-lc-reachable-nodes-in-subdivided-graph'),
    ('roadmap-lc-reconstruct-itinerary'),
    ('roadmap-lc-recover-binary-search-tree'),
    ('roadmap-lc-reducing-dishes'),
    ('roadmap-lc-redundant-connection-ii'),
    ('roadmap-lc-regions-cut-by-slashes'),
    ('roadmap-lc-remove-boxes'),
    ('roadmap-lc-remove-covered-intervals'),
    ('roadmap-lc-remove-max-number-of-edges-to-keep-graph-fully-traversable'),
    ('roadmap-lc-repeated-string-match'),
    ('roadmap-lc-rotate-string'),
    ('roadmap-lc-search-in-a-binary-search-tree'),
    ('roadmap-lc-second-minimum-time-to-reach-destination'),
    ('roadmap-lc-serialize-and-deserialize-bst'),
    ('roadmap-lc-shifting-letters-ii'),
    ('roadmap-lc-shortest-path-to-get-all-keys'),
    ('roadmap-lc-shortest-path-with-alternating-colors'),
    ('roadmap-lc-smallest-integer-divisible-by-k'),
    ('roadmap-lc-smallest-subtree-with-all-the-deepest-nodes'),
    ('roadmap-lc-spiral-matrix-iii'),
    ('roadmap-lc-sum-of-distances-in-tree'),
    ('roadmap-lc-sum-of-subarray-ranges'),
    ('roadmap-lc-sum-root-to-leaf-numbers'),
    ('roadmap-lc-super-egg-drop'),
    ('roadmap-lc-take-gifts-from-the-richest-pile'),
    ('roadmap-lc-total-cost-to-hire-k-workers'),
    ('roadmap-lc-two-sum-ii'),
    ('roadmap-lc-two-sum-iv-input-is-a-bst'),
    ('roadmap-lc-unique-binary-search-trees'),
    ('roadmap-lc-unique-binary-search-trees-ii'),
    ('roadmap-lc-valid-arrangement-of-pairs'),
    ('roadmap-lc-valid-parenthesis-string'),
    ('roadmap-lc-verify-preorder-serialization-of-a-binary-tree'),
    ('roadmap-lc-water-and-jug-problem'),
    ('roadmap-lc-wiggle-subsequence'),
    ('roman-to-integer'),
    ('rotate-array'),
    ('rotate-image'),
    ('rotate-list'),
    ('rotting-oranges'),
    ('running-sum-of-1d-array'),
    ('russian-doll-envelopes'),
    ('russian-doll-envelopes-bs'),
    ('same-tree'),
    ('satisfiability-of-equality-equations'),
    ('search-a-2d-matrix'),
    ('search-a-2d-matrix-ii'),
    ('search-a-2d-matrix-ii-mat'),
    ('search-in-rotated-sorted-array'),
    ('search-in-rotated-sorted-array-ii'),
    ('search-insert-position'),
    ('search-suggestions-system'),
    ('self-dividing-numbers'),
    ('serialize-and-deserialize-binary-tree'),
    ('set-matrix-zeroes'),
    ('short-encoding-of-words'),
    ('shortest-bridge'),
    ('shortest-common-supersequence'),
    ('shortest-palindrome'),
    ('shortest-path-in-a-grid-with-obstacles-elimination'),
    ('shortest-path-in-a-grid-with-obstacles-elimination-mat'),
    ('shortest-path-in-binary-matrix'),
    ('shortest-path-visiting-all-nodes'),
    ('shortest-subarray-with-sum-at-least-k'),
    ('simplify-path'),
    ('single-element-in-a-sorted-array'),
    ('single-number'),
    ('single-number-ii'),
    ('single-number-iii'),
    ('single-threaded-cpu'),
    ('sliding-puzzle'),
    ('sliding-window-maximum'),
    ('sliding-window-maximum-sq'),
    ('sliding-window-median'),
    ('sliding-window-median-heap'),
    ('smallest-range-covering-elements-from-k-lists'),
    ('smallest-sufficient-team'),
    ('snakes-and-ladders'),
    ('sort-an-array'),
    ('sort-array-by-increasing-frequency'),
    ('sort-array-by-parity'),
    ('sort-characters-by-frequency'),
    ('sort-characters-by-frequency-heap'),
    ('sort-colors'),
    ('sort-items-by-groups-respecting-dependencies'),
    ('sort-list'),
    ('sort-the-matrix-diagonally'),
    ('spiral-matrix'),
    ('spiral-matrix-ii'),
    ('split-a-string-into-the-max-number-of-unique-substrings'),
    ('split-array-into-consecutive-subsequences'),
    ('split-array-largest-sum'),
    ('sqrtx'),
    ('squares-of-a-sorted-array'),
    ('strange-printer'),
    ('stream-of-characters'),
    ('string-to-integer-atoi'),
    ('subarray-sum-equals-k'),
    ('subarray-sums-divisible-by-k'),
    ('subarrays-with-k-different-integers'),
    ('subsets-bt'),
    ('subsets-ii-bt'),
    ('substring-with-concatenation-of-all-words'),
    ('subtree-of-another-tree'),
    ('sudoku-solver'),
    ('sum-of-subarray-minimums'),
    ('sum-of-two-integers'),
    ('super-pow'),
    ('surrounded-regions'),
    ('swap-nodes-in-pairs'),
    ('swim-in-rising-water'),
    ('symmetric-tree'),
    ('target-sum'),
    ('task-scheduler'),
    ('task-scheduler-heap'),
    ('text-justification'),
    ('the-skyline-problem'),
    ('the-skyline-problem-seg'),
    ('to-lower-case'),
    ('toeplitz-matrix'),
    ('top-k-frequent-elements'),
    ('top-k-frequent-elements-heap'),
    ('top-k-frequent-words'),
    ('top-k-frequent-words-heap'),
    ('total-hamming-distance'),
    ('transpose-matrix'),
    ('trapping-rain-water'),
    ('trapping-rain-water-arr'),
    ('trapping-rain-water-ii'),
    ('trapping-rain-water-sq'),
    ('triangle'),
    ('two-city-scheduling'),
    ('two-sum'),
    ('two-sum-ii-input-array-is-sorted'),
    ('ugly-number-ii'),
    ('ugly-number-iii'),
    ('unique-number-of-occurrences'),
    ('unique-paths'),
    ('unique-paths-ii'),
    ('utf-8-validation'),
    ('valid-anagram'),
    ('valid-palindrome'),
    ('valid-parentheses'),
    ('valid-perfect-square'),
    ('valid-sudoku'),
    ('validate-binary-search-tree'),
    ('vertical-order-traversal-of-a-binary-tree'),
    ('video-stitching'),
    ('wiggle-sort'),
    ('wiggle-sort-ii'),
    ('wildcard-matching'),
    ('word-break'),
    ('word-break-ii-bt'),
    ('word-ladder'),
    ('word-ladder-ii'),
    ('word-search'),
    ('word-search-bt'),
    ('word-search-ii-bt'),
    ('word-search-ii-trie'),
    ('word-search-mat'),
    ('xor-operation-in-an-array'),
    ('zigzag-conversion')
on conflict (problem_id) do nothing;

-- =============================================
-- 1. USER PET STATE
-- =============================================

create table public.user_pet_state (
    user_id uuid primary key
        references auth.users(id) on delete cascade,

    xp integer not null default 0
        check (xp >= 0),

    last_solved_at timestamptz
        check (last_solved_at is null or isfinite(last_solved_at)),

    unlocked_cosmetics text[] not null default '{}'
        check (unlocked_cosmetics <@ array['star-pin', 'grad-cap', 'sparkle-burst']::text[]),

    equipped_cosmetic text
        check (
            equipped_cosmetic is null
            or equipped_cosmetic in ('none', 'star-pin', 'grad-cap')
        ),

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create trigger user_pet_state_set_updated_at
before update on public.user_pet_state
for each row
execute function public.set_updated_at();

alter table public.user_pet_state
enable row level security;

revoke all on table public.user_pet_state
from public, anon, authenticated;

grant select on table public.user_pet_state
to authenticated;

create policy user_pet_state_select_own
on public.user_pet_state
for select
to authenticated
using (
    (select auth.uid()) = user_id
);

-- =============================================
-- 2. IDEMPOTENT XP AWARD LEDGER
-- =============================================

create table public.user_pet_xp_awards (
    user_id uuid not null
        references auth.users(id) on delete cascade,

    problem_id text not null
        check (
            btrim(
                problem_id,
                U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'
            ) <> ''
        ),

    xp_awarded integer not null default 10
        check (xp_awarded > 0),

    solved_at timestamptz not null
        check (isfinite(solved_at)),

    created_at timestamptz not null default now(),

    primary key (user_id, problem_id)
);

alter table public.user_pet_xp_awards
enable row level security;

revoke all on table public.user_pet_xp_awards
from public, anon, authenticated;

grant select on table public.user_pet_xp_awards
to authenticated;

create policy user_pet_xp_awards_select_own
on public.user_pet_xp_awards
for select
to authenticated
using (
    (select auth.uid()) = user_id
);

-- =============================================
-- 3. ATOMIC IDEMPOTENT XP SYNC RPC
-- =============================================

-- Ensure no legacy 2-argument overload accepting caller-supplied problem IDs remains.
drop function if exists public.sync_user_pet_state(uuid, text[]);

create function public.sync_user_pet_state(
    p_expected_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user_id uuid := auth.uid();
    v_xp_per_problem constant integer := 10;
    v_newly_awarded_ids text[] := '{}';
    v_added_xp integer := 0;
    v_max_solved_at timestamptz;
    v_state public.user_pet_state%rowtype;
    v_unlocked text[] := '{}';
    v_awarded_count integer := 0;
begin
    if v_user_id is null
       or v_user_id is distinct from p_expected_user_id
    then
        raise exception 'Authentication session mismatch'
            using errcode = '42501';
    end if;

    -- Serialize concurrent pet XP awards for the same user across tabs/devices.
    perform pg_advisory_xact_lock(
        hashtextextended('dsa-pet:' || v_user_id::text, 0)
    );

    -- Ensure the user's pet row exists before reading or updating it.
    insert into public.user_pet_state (user_id)
    values (v_user_id)
    on conflict (user_id) do nothing;

    -- Award XP strictly for confirmed completed problems present in the
    -- database-owned catalog table that have never been rewarded for this account.
    -- Future-dated or non-finite completed_at timestamps are clamped to now().
    with newly_inserted as (
        insert into public.user_pet_xp_awards (
            user_id,
            problem_id,
            xp_awarded,
            solved_at
        )
        select
            p.user_id,
            p.problem_id,
            v_xp_per_problem,
            case
                when p.completed_at is null
                  or not isfinite(p.completed_at)
                  or p.completed_at > now()
                then now()
                else p.completed_at
            end
        from public.user_progress as p
        inner join public.dsa_problem_catalog as c
            on c.problem_id = p.problem_id
        where p.user_id = v_user_id
          and p.completed = true
        on conflict (user_id, problem_id) do nothing
        returning problem_id, xp_awarded, solved_at
    )
    select
        coalesce(array_agg(problem_id order by problem_id), '{}'),
        coalesce(sum(xp_awarded), 0)::integer,
        max(solved_at)
    into
        v_newly_awarded_ids,
        v_added_xp,
        v_max_solved_at
    from newly_inserted;

    select *
    into v_state
    from public.user_pet_state
    where user_id = v_user_id
    for update;

    v_state.xp := v_state.xp + v_added_xp;

    if v_max_solved_at is not null then
        v_state.last_solved_at := greatest(
            coalesce(v_state.last_solved_at, v_max_solved_at),
            v_max_solved_at
        );
    end if;

    -- Cosmetics never lock again once unlocked.
    v_unlocked := coalesce(v_state.unlocked_cosmetics, '{}');
    if v_state.xp >= 100 and not ('star-pin' = any(v_unlocked)) then
        v_unlocked := array_append(v_unlocked, 'star-pin');
    end if;
    if v_state.xp >= 220 and not ('grad-cap' = any(v_unlocked)) then
        v_unlocked := array_append(v_unlocked, 'grad-cap');
    end if;
    if v_state.xp >= 520 and not ('sparkle-burst' = any(v_unlocked)) then
        v_unlocked := array_append(v_unlocked, 'sparkle-burst');
    end if;

    update public.user_pet_state
    set
        xp = v_state.xp,
        last_solved_at = v_state.last_solved_at,
        unlocked_cosmetics = v_unlocked
    where user_id = v_user_id
    returning *
    into v_state;

    select count(*)::integer
    into v_awarded_count
    from public.user_pet_xp_awards
    where user_id = v_user_id;

    return jsonb_build_object(
        'xp', v_state.xp,
        'last_solved_at', v_state.last_solved_at,
        'unlocked_cosmetics', to_jsonb(v_state.unlocked_cosmetics),
        'equipped_cosmetic', v_state.equipped_cosmetic,
        'newly_awarded_ids', to_jsonb(v_newly_awarded_ids),
        'awarded_count', v_awarded_count
    );
end;
$$;

revoke all on function public.sync_user_pet_state(uuid)
from public, anon, authenticated;

grant execute on function public.sync_user_pet_state(uuid)
to authenticated;

-- =============================================
-- 4. EQUIP COSMETIC RPC
-- =============================================

create function public.set_user_pet_cosmetic(
    p_expected_user_id uuid,
    p_cosmetic text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user_id uuid := auth.uid();
    v_state public.user_pet_state%rowtype;
begin
    if v_user_id is null
       or v_user_id is distinct from p_expected_user_id
    then
        raise exception 'Authentication session mismatch'
            using errcode = '42501';
    end if;

    if p_cosmetic is not null
       and p_cosmetic not in ('none', 'star-pin', 'grad-cap')
    then
        raise exception 'Invalid cosmetic option'
            using errcode = '22023';
    end if;

    perform pg_advisory_xact_lock(
        hashtextextended('dsa-pet:' || v_user_id::text, 0)
    );

    insert into public.user_pet_state (user_id)
    values (v_user_id)
    on conflict (user_id) do nothing;

    select *
    into v_state
    from public.user_pet_state
    where user_id = v_user_id
    for update;

    if p_cosmetic in ('star-pin', 'grad-cap')
       and not (p_cosmetic = any(coalesce(v_state.unlocked_cosmetics, '{}')))
    then
        raise exception 'Cosmetic not yet unlocked'
            using errcode = '42501';
    end if;

    update public.user_pet_state
    set equipped_cosmetic = p_cosmetic
    where user_id = v_user_id
    returning *
    into v_state;

    return jsonb_build_object(
        'equipped_cosmetic', v_state.equipped_cosmetic
    );
end;
$$;

revoke all on function public.set_user_pet_cosmetic(uuid, text)
from public, anon, authenticated;

grant execute on function public.set_user_pet_cosmetic(uuid, text)
to authenticated;
