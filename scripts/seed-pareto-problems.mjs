import Database from "better-sqlite3";
import path from "node:path";

const problems = [
  [217, "Contains Duplicate", "Easy", "contains-duplicate"],
  [242, "Valid Anagram", "Easy", "valid-anagram"],
  [1, "Two Sum", "Easy", "two-sum"],
  [49, "Group Anagrams", "Medium", "group-anagrams"],
  [347, "Top K Frequent Elements", "Medium", "top-k-frequent-elements"],
  [36, "Valid Sudoku", "Medium", "valid-sudoku"],
  [238, "Product of Array Except Self", "Medium", "product-of-array-except-self"],
  [128, "Longest Consecutive Sequence", "Medium", "longest-consecutive-sequence"],
  [125, "Valid Palindrome", "Easy", "valid-palindrome"],
  [167, "Two Sum II - Input Array Is Sorted", "Medium", "two-sum-ii-input-array-is-sorted"],
  [15, "3Sum", "Medium", "3sum"],
  [11, "Container With Most Water", "Medium", "container-with-most-water"],
  [121, "Best Time to Buy and Sell Stock", "Easy", "best-time-to-buy-and-sell-stock"],
  [3, "Longest Substring Without Repeating Characters", "Medium", "longest-substring-without-repeating-characters"],
  [424, "Longest Repeating Character Replacement", "Medium", "longest-repeating-character-replacement"],
  [20, "Valid Parentheses", "Easy", "valid-parentheses"],
  [155, "Min Stack", "Medium", "min-stack"],
  [739, "Daily Temperatures", "Medium", "daily-temperatures"],
  [704, "Binary Search", "Easy", "binary-search"],
  [153, "Find Minimum in Rotated Sorted Array", "Medium", "find-minimum-in-rotated-sorted-array"],
  [33, "Search in Rotated Sorted Array", "Medium", "search-in-rotated-sorted-array"],
  [206, "Reverse Linked List", "Easy", "reverse-linked-list"],
  [21, "Merge Two Sorted Lists", "Easy", "merge-two-sorted-lists"],
  [143, "Reorder List", "Medium", "reorder-list"],
  [19, "Remove Nth Node From End of List", "Medium", "remove-nth-node-from-end-of-list"],
  [141, "Linked List Cycle", "Easy", "linked-list-cycle"],
  [146, "LRU Cache", "Medium", "lru-cache"],
  [226, "Invert Binary Tree", "Easy", "invert-binary-tree"],
  [104, "Maximum Depth of Binary Tree", "Easy", "maximum-depth-of-binary-tree"],
  [543, "Diameter of Binary Tree", "Easy", "diameter-of-binary-tree"],
  [110, "Balanced Binary Tree", "Easy", "balanced-binary-tree"],
  [100, "Same Tree", "Easy", "same-tree"],
  [572, "Subtree of Another Tree", "Easy", "subtree-of-another-tree"],
  [235, "Lowest Common Ancestor of a Binary Search Tree", "Medium", "lowest-common-ancestor-of-a-binary-search-tree"],
  [102, "Binary Tree Level Order Traversal", "Medium", "binary-tree-level-order-traversal"],
  [199, "Binary Tree Right Side View", "Medium", "binary-tree-right-side-view"],
  [1448, "Count Good Nodes in Binary Tree", "Medium", "count-good-nodes-in-binary-tree"],
  [98, "Validate Binary Search Tree", "Medium", "validate-binary-search-tree"],
  [230, "Kth Smallest Element in a BST", "Medium", "kth-smallest-element-in-a-bst"],
  [703, "Kth Largest Element in a Stream", "Easy", "kth-largest-element-in-a-stream"],
  [1046, "Last Stone Weight", "Easy", "last-stone-weight"],
  [215, "Kth Largest Element in an Array", "Medium", "kth-largest-element-in-an-array"],
  [200, "Number of Islands", "Medium", "number-of-islands"],
  [695, "Max Area of Island", "Medium", "max-area-of-island"],
  [133, "Clone Graph", "Medium", "clone-graph"],
  [417, "Pacific Atlantic Water Flow", "Medium", "pacific-atlantic-water-flow"],
  [130, "Surrounded Regions", "Medium", "surrounded-regions"],
  [207, "Course Schedule", "Medium", "course-schedule"],
  [210, "Course Schedule II", "Medium", "course-schedule-ii"],
].map(([number, title, difficulty, slug], index) => ({
  pareto_order: index + 1,
  leetcode_number: number,
  title,
  difficulty,
  leetcode_url: `https://leetcode.com/problems/${slug}/`,
}));

function validateDataset() {
  if (problems.length !== 49) {
    throw new Error(`Expected 49 problems, received ${problems.length}.`);
  }

  const numbers = new Set();
  const orders = new Set();
  const difficulties = new Set(["Easy", "Medium", "Hard"]);
  const canonicalUrl = /^https:\/\/leetcode\.com\/problems\/[a-z0-9-]+\/$/;

  for (const problem of problems) {
    if (!Number.isInteger(problem.leetcode_number) || problem.leetcode_number <= 0) {
      throw new Error(`Invalid problem number: ${problem.leetcode_number}.`);
    }
    if (numbers.has(problem.leetcode_number)) {
      throw new Error(`Duplicate problem number: ${problem.leetcode_number}.`);
    }
    if (orders.has(problem.pareto_order)) {
      throw new Error(`Duplicate Pareto position: ${problem.pareto_order}.`);
    }
    if (problem.title.trim().length === 0) {
      throw new Error(`Problem ${problem.leetcode_number} has a blank title.`);
    }
    if (!difficulties.has(problem.difficulty)) {
      throw new Error(`Problem ${problem.leetcode_number} has an invalid difficulty.`);
    }
    if (!canonicalUrl.test(problem.leetcode_url)) {
      throw new Error(`Problem ${problem.leetcode_number} has a malformed URL.`);
    }

    numbers.add(problem.leetcode_number);
    orders.add(problem.pareto_order);
  }

  if (numbers.size !== 49 || orders.size !== 49) {
    throw new Error("The dataset must contain 49 unique numbers and positions.");
  }
  if (!problems.every((problem, index) => problem.pareto_order === index + 1)) {
    throw new Error("Pareto positions must be sequential from 1 through 49.");
  }
}

validateDataset();

const databasePath = path.join(process.cwd(), "data", "leet-tracker.db");
const db = new Database(databasePath);
db.pragma("foreign_keys = ON");

const insertProblem = db.prepare(`
  INSERT INTO problems (
    leetcode_number,
    title,
    difficulty,
    leetcode_url,
    status,
    notes,
    pareto_order
  ) VALUES (
    @leetcode_number,
    @title,
    @difficulty,
    @leetcode_url,
    'Unsolved',
    '',
    @pareto_order
  )
`);

const seed = db.transaction(() => {
  for (const table of ["review_history", "fsrs_cards", "problems"]) {
    if (db.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get()) {
      throw new Error("Sample import requires an empty tracker. No data changed.");
    }
  }

  for (const problem of problems) {
    insertProblem.run(problem);
  }

  const verification = db.prepare(`
    SELECT
      COUNT(*) AS total,
      COUNT(DISTINCT leetcode_number) AS unique_numbers,
      COUNT(DISTINCT pareto_order) AS unique_positions,
      MIN(pareto_order) AS first_position,
      MAX(pareto_order) AS last_position,
      SUM(CASE WHEN status = 'Unsolved' THEN 1 ELSE 0 END) AS unsolved,
      SUM(CASE WHEN notes = '' THEN 1 ELSE 0 END) AS blank_notes
    FROM problems
  `).get();

  const fsrsCards = db.prepare("SELECT COUNT(*) AS count FROM fsrs_cards").get().count;
  const reviewHistory = db.prepare("SELECT COUNT(*) AS count FROM review_history").get().count;

  const valid =
    verification.total === 49 &&
    verification.unique_numbers === 49 &&
    verification.unique_positions === 49 &&
    verification.first_position === 1 &&
    verification.last_position === 49 &&
    verification.unsolved === 49 &&
    verification.blank_notes === 49 &&
    fsrsCards === 0 &&
    reviewHistory === 0;

  if (!valid) {
    throw new Error(`Import verification failed: ${JSON.stringify({
      ...verification,
      fsrs_cards: fsrsCards,
      review_history: reviewHistory,
    })}`);
  }

  return { ...verification, fsrs_cards: fsrsCards, review_history: reviewHistory };
});

try {
  const result = seed();
  console.log(JSON.stringify(result, null, 2));
} finally {
  db.close();
}
