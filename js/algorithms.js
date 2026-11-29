/**
 * algorithms.js
 * Manual implementations of sorting and supporting algorithms.
 * Array.sort() is NOT used for sorting modes.
 */

/* =========================================================
   MERGE SORT
   Time  Complexity: O(N log N) — best, average, worst
   Space Complexity: O(N)
   ========================================================= */

/**
 * Merge two already-sorted sub-arrays into a single sorted array using the given comparator.
 * Elements are compared pairwise and remaining tail elements are appended at the end.
 */
function merge(left, right, compareFn) {
    const result = [];
    let i = 0, j = 0;
    while (i < left.length && j < right.length) {
        if (compareFn(left[i], right[j]) <= 0) {
            result.push(left[i++]);
        } else {
            result.push(right[j++]);
        }
    }
    // Append remaining elements
    while (i < left.length) result.push(left[i++]);
    while (j < right.length) result.push(right[j++]);
    return result;
}

/**
 * Sort an array without mutating the original using recursive Merge Sort (O(N log N)).
 * Splits the array in half until single-element slices remain, then merges them back in order.
 */
function mergeSort(arr, compareFn) {
    if (arr.length <= 1) return arr.slice();
    const mid   = Math.floor(arr.length / 2);
    const left  = mergeSort(arr.slice(0, mid),  compareFn);
    const right = mergeSort(arr.slice(mid),      compareFn);
    return merge(left, right, compareFn);
}

/**
 * Sort waveguide mode objects in ascending order of cutoff frequency using Merge Sort.
 * Measures execution duration in milliseconds and returns both the sorted array and timing.
 */
function sortModesByCutoff(modes) {
    const t0     = performance.now();
    const sorted = mergeSort(modes, (a, b) => a.cutoffFrequencyHz - b.cutoffFrequencyHz);
    const timeMs = performance.now() - t0;
    return { sorted, timeMs };
}

/* =========================================================
   LINEAR SEARCH
   Time Complexity: O(N)
   ========================================================= */

/**
 * Perform a case-insensitive linear search (O(N)) to find a mode by its exact name.
 * Returns an object indicating whether the mode was found, the mode record, and its index.
 */
function linearSearchByName(modes, modeName) {
    const target = modeName.trim().toUpperCase();
    for (let i = 0; i < modes.length; i++) {
        if (modes[i].modeName.toUpperCase() === target) {
            return { found: true, mode: modes[i], index: i };
        }
    }
    return { found: false, mode: null, index: -1 };
}

/* =========================================================
   FILTER OPERATIONS — O(N) each
   ========================================================= */

/**
 * Return all modes whose cutoff frequency is strictly below the specified frequency in Hz.
 * Runs in O(N) time by scanning the mode list once.
 */
function filterBelowFrequency(modes, fHz) {
    return modes.filter(m => m.cutoffFrequencyHz < fHz);
}

/**
 * Return all modes whose cutoff frequency falls inclusively within [minHz, maxHz].
 * Used for band-limited filtering in the Search & Filter module.
 */
function filterByFrequencyRange(modes, minHz, maxHz) {
    return modes.filter(m => m.cutoffFrequencyHz >= minHz && m.cutoffFrequencyHz <= maxHz);
}

/**
 * Return only the modes whose propagation status is 'Propagating'.
 * Filters out evanescent and at-cutoff modes in O(N) time.
 */
function filterPropagating(modes) {
    return modes.filter(m => m.propagationStatus === 'Propagating');
}

/**
 * Return only the modes whose propagation status is 'Evanescent'.
 * Filters out propagating and at-cutoff modes in O(N) time.
 */
function filterEvanescent(modes) {
    return modes.filter(m => m.propagationStatus === 'Evanescent');
}

/**
 * Filter modes by mode family ('TE', 'TM', or 'All').
 * Returns a shallow copy of all modes when 'All' is selected.
 */
function filterByType(modes, type) {
    if (type === 'All') return modes.slice();
    return modes.filter(m => m.type === type);
}

/**
 * Apply type, propagation status, and cutoff frequency range filters in a single O(N) pass.
 * Any omitted or 'All' criterion in opts is ignored so filters compose cleanly.
 */
function combinedFilter(modes, opts = {}) {
    return modes.filter(m => {
        if (opts.type   && opts.type   !== 'All' && m.type               !== opts.type)   return false;
        if (opts.status && opts.status !== 'All' && m.propagationStatus  !== opts.status) return false;
        if (opts.minHz  !== undefined && m.cutoffFrequencyHz < opts.minHz)                return false;
        if (opts.maxHz  !== undefined && m.cutoffFrequencyHz > opts.maxHz)                return false;
        return true;
    });
}

/* =========================================================
   ALGORITHM METADATA (for the UI documentation section)
   ========================================================= */
const ALGORITHM_INFO = {
    mergeSort: {
        name:        'Merge Sort',
        bestCase:    'O(N log N)',
        averageCase: 'O(N log N)',
        worstCase:   'O(N log N)',
        space:       'O(N)',
        stable:      true,
        description: 'Divides the array in half recursively until single-element subarrays remain, then merges pairs of sorted subarrays back together. The merge step runs in O(N) per level, and there are O(log N) levels.',
        pseudocode: `function mergeSort(arr):
    if arr.length <= 1: return arr
    mid   = floor(arr.length / 2)
    left  = mergeSort(arr[0..mid])
    right = mergeSort(arr[mid..end])
    return merge(left, right)

function merge(left, right):
    result = []
    i = j = 0
    while i < left.length AND j < right.length:
        if left[i] <= right[j]:
            result.append(left[i++])
        else:
            result.append(right[j++])
    append remaining left or right to result
    return result`
    },
    linearSearch: {
        name:        'Linear Search',
        bestCase:    'O(1)',
        averageCase: 'O(N)',
        worstCase:   'O(N)',
        space:       'O(1)',
        stable:      true,
        description: 'Iterates through every element in the array comparing it to the target. Returns the first match or signals not-found after exhausting the array.',
        pseudocode: `function linearSearch(arr, target):
    for i = 0 to arr.length - 1:
        if arr[i].modeName == target:
            return { found: true, index: i }
    return { found: false, index: -1 }`
    },
    filter: {
        name:        'Array Filter',
        bestCase:    'O(N)',
        averageCase: 'O(N)',
        worstCase:   'O(N)',
        space:       'O(K)  (K = matching elements)',
        description: 'Traverses every element and collects those that satisfy the predicate condition. Applied independently for type, status, and frequency range filters.',
        pseudocode: `function filter(arr, predicate):
    result = []
    for each element e in arr:
        if predicate(e):
            result.append(e)
    return result`
    },
    modeGeneration: {
        name:        'Mode Generation (Nested Loop)',
        bestCase:    'O(M × N)',
        averageCase: 'O(M × N)',
        worstCase:   'O(M × N)',
        space:       'O(M × N)',
        description: 'Two nested loops enumerate all (m, n) combinations. Validity rules (TE00 excluded; TM requires m≥1, n≥1) are checked inside the loop. A Set guards against duplicates in O(1) amortized time.',
        pseudocode: `for m = 0 to mMax:
    for n = 0 to nMax:
        if type == TE AND (m==0 AND n==0): skip
        if type == TM AND (m==0 OR  n==0): skip
        key = "type_m_n"
        if key in seen: skip
        seen.add(key)
        modes.push(createMode(m, n))`
    }
};

window.WGAlgorithms = {
    merge, mergeSort,
    sortModesByCutoff,
    linearSearchByName,
    filterBelowFrequency, filterByFrequencyRange,
    filterPropagating, filterEvanescent,
    filterByType, combinedFilter,
    ALGORITHM_INFO
};

