# Dropdown regression check

The quotation builder and package import modal use SearchableDropdown. Both pass local options. Neither used MultipleSelector or its asynchronous search.

## Check the active dropdown

1. Render SearchableDropdown with two options named Alpha and Beta. Use each name as its id and value. Record each value passed to handleSelect.
2. Open the dropdown. Expect both options, no selection callback and no search request.
3. Paste 10,000 copies of x into the search box. Expect “No options found.” Clear the input and confirm both options return.
4. Press ArrowDown. Expect Beta to be highlighted and no callback yet. Press Enter. Expect one callback with Beta and a closed dropdown.

Before and after removal, a local browser fixture using a synthetic paste input event recorded the same result.

```text
focus Alpha,Beta selections 0
paste 10000 No options found.
after arrow 0
after Enter ["Beta"]
```

## Reproduce the retired behavior at 66ab6845

Mount MultipleSelector with triggerSearchOnFocus, a 20 ms debounce and an onSearch callback that returns the query as the option label. Delay “old” by 350 ms and “new” by 5 ms. Focus the input, enter “old”, then enter “new” 100 ms later.

The fixture recorded `["","","old","new","new","old"]`. The list showed “new” and then reverted to “old”. The component ran search on focus and again when the list opened. For nonempty input, both branches of the search effect ran. Each response replaced the list regardless of the current query.

If asynchronous selection returns, assert one call on focus and one per debounced query. Resolve “old” last and verify that “new” stays visible.
