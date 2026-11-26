# Debug Analysis: formData Empty in POST /contracts/preview

## 1. Frontend Flow Summary

### formData State
- **Location**: `useState<Record<string, string>>({})` (line ~79)
- **Initial value**: `{}`
- **Updated by**: `setFormData` inside variable input `onChange` handlers

### setFormData Calls
- **Single location**: Variable inputs in the RIGHT column (lines ~339-354)
- **Condition**: Only rendered when `selectedCodes.has(clause.clauseCode)` AND `clause.variables` has items
- **Pattern**: `setFormData(prev => ({ ...prev, [variable.variable]: e.target.value }))`

### Variable Inputs
- **Location**: Nested inside `groupedClauses.map` → `categoryClauses.map` → `(clause.variables ?? []).map`
- **Visibility**: Inputs only render when the clause is **selected** (checkbox checked)

### buildPayload()
- **Location**: Lines ~127-139
- **Called from**: `handlePreview` and `handleGenerate`
- **Reads**: `formData`, `contractType`, `selectedCodes`

### Preview/Generate Handlers
- Both call `buildPayload()` and send result to the API
- Both are `async` – potential for stale closure

---

## 2. Debug Logs Added

| Location | Log |
|----------|-----|
| Variable input `onChange` | `"INPUT CHANGE"`, variable.variable, e.target.value |
| Inside `setFormData` updater | `"UPDATED FORM DATA:"`, updated object |
| Inside `buildPayload()` | `"BUILD PAYLOAD FORM DATA:"`, formData |
| Before fetch in preview | `"SENDING PAYLOAD:"`, payload |
| Before fetch in generate | `"SENDING PAYLOAD (generate):"`, payload |

---

## 3. Verification Checklist

When testing in the browser console:

1. **Type into an input** → Expect: `INPUT CHANGE` and `UPDATED FORM DATA` with populated object
2. **Click "Vista previa"** → Expect: `BUILD PAYLOAD FORM DATA` and `SENDING PAYLOAD` with `data` containing your values
3. **If `data: {}`** → Trace back: which log showed empty first?

---

## 4. Root Cause: React Stale Closure

### Where Data Loss Occurs

Data loss occurs inside **`handlePreview`** (and `handleGenerate`) when `buildPayload()` is invoked.

`buildPayload` closes over `formData`. The `handlePreview` passed to the button’s `onClick` is created during render. React state updates are asynchronous, so:

1. User types → `setFormData` is called
2. React schedules a re-render
3. User clicks "Vista previa" before the re-render
4. The `onClick` handler is still the one from the previous render
5. That handler’s `formData` is still `{}`
6. `buildPayload()` uses that stale `formData` → `data: {}`

### Why It Happens

- Event handlers close over state from the render in which they were created.
- `setState` does not update state immediately; the next render sees the new value.
- If the user acts quickly, the handler can run before that re-render.
- Async handlers (`async () => {}`) do not change this; the closure is captured when the handler is created.

### Other Possible Causes

- **Remount**: Parent/key change or Next.js navigation could remount the component and reset `formData`.
- **Inputs not rendered**: If no clause is selected, no variable inputs exist, so `formData` stays `{}`.

---

## 5. Minimal Fix Applied

### Change: Use `useRef` for Latest formData

```tsx
const formDataRef = useRef(formData);
formDataRef.current = formData;  // Keep ref in sync on every render

const buildPayload = () => {
  const currentFormData = formDataRef.current;  // Always read latest
  return {
    contract_type: contractType,
    data: Object.fromEntries(
      Object.entries(currentFormData).map(([k, v]) => [k, v != null ? String(v) : ""])
    ) as Record<string, string>,
    selected_clause_codes: Array.from(selectedCodes),
  };
};
```

### Why This Fixes It

- `formDataRef` is a mutable ref updated on every render.
- `formDataRef.current` always holds the latest `formData`.
- `buildPayload` reads from `formDataRef.current` instead of `formData` from the closure.
- The payload sent to the API uses the current form values even if the handler was created in an earlier render.

---

## 6. Removing Debug Logs

After confirming the fix, remove:

- `console.log("INPUT CHANGE", ...)`
- `console.log("UPDATED FORM DATA:", ...)`
- `console.log("BUILD PAYLOAD FORM DATA:", ...)`
- `console.log("SENDING PAYLOAD:", ...)`
- `console.log("FORM DATA:", formData)` in handlePreview
