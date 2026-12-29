# Learn binary search in the Visualization Lab

Binary search finds a target in a sorted array by repeatedly cutting the remaining
search range in half. This walkthrough uses the [Binary Search lesson](https://dsa-studio-nine.vercel.app/visualizations/binary-search)
and works in guest mode.

## Follow a successful search

1. Open the lesson and expand **Custom input**.
2. Enter `7 | -8, -3, 0, 4, 7, 14, 19` and select **Apply input**. The target
   goes before the `|` and the array values after it.
3. Select **Next** to compare the target with the midpoint. The first midpoint
   is index 3, which contains `4`.
4. Advance until the left boundary moves to index 4. The next midpoint is
   index 5, containing `14`, so the right boundary moves to index 4.
5. Advance again to see the match at index 4. Indices start at zero.

The step explanation and highlighted pseudocode show which decision was made.
Use **Prev** to revisit a decision, or move the step timeline to jump to it.
**Play** advances automatically. If reduced motion is enabled, use the step
controls or timeline instead.

## Try a target that is absent

1. Apply `6 | -8, -3, 0, 4, 7, 14, 19`.
2. Step forward until the remaining range is empty. The lesson reports no match.
3. Try `6 | 4, 0, 7`. The lesson rejects the input because the values are not
   in ascending order. Sort the values and apply again to continue.

Binary search relies on sorted values to decide which half can be discarded.
For an unsorted array, that decision could discard the target itself.

## Practice independently

Try searching for the first and last values in the array. Predict the next
boundary before advancing each step. Then select **Practice this topic** to find
related problems in the library. Use **Restore default** in Custom input to return
to the lesson's original example.
