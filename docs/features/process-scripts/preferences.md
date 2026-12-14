# Preferences in Process Scripts

> **Last updated:** 2026-12-14
> **Applies to:** process scripts (module files) · Display Logic

---

## Overview

ERP preferences are loaded from the backend at login and cached in
`localStorage["etendo_preferences"]`. The new UI injects an `OB` shim
into every dynamic script so they can read preferences using the same
`OB.PropertyStore.get()` API as the classic Openbravo/Etendo UI —
no migration of the reading pattern is required.

### Data flow

```
Login
  └── UserProvider.updateSessionInfo()
        └── GET /api/preferences
              └── PreferencesService.java   (resolves per client/org/user/role)
                    └── localStorage["etendo_preferences"]  { KEY: "Y"|"N"|"value", ... }
```

At runtime each script execution receives `OB` as an injected variable:

```
executeStringFunction(code, { OB: createOBShim(), callAction, ... }, ...args)
                                     │
                                     └── OB.PropertyStore.get(key)
                                           ├── 1. exact match in localStorage prefs
                                           ├── 2. case-insensitive fallback
                                           └── 3. undefined (key not found)
```

---

## Availability by script type

| Script type | `OB.PropertyStore.get()` |
|---|:---:|
| **Display Logic** (buttons / fields) | ✅ |
| **Process scripts** (every hook of a module file) | ✅ |

---

## Display Logic

Evaluated as a plain expression — no `async`, no `await`.

```javascript
// Show button only when UOM management is active
OB.PropertyStore.get('UomManagement') === 'Y'

// Hide field when exact validation preference is off
OB.PropertyStore.get('MYMOD_ExactValidation') !== 'Y'

// Combine with a form field value
OB.PropertyStore.get('UomManagement') === 'Y' && @isActive@ === 'Y'

// Short-hand using the # prefix (equivalent)
@#UomManagement@ === 'Y'
```

> ⚠️ **Never start a Display Logic expression with a `//` comment.**
> The engine wraps the code as `return <expression>`. A leading comment
> triggers ASI: `return // comment` → implicit `return undefined` → field
> is always hidden.

---

## Process scripts

The functions of a module file ([module-scripts.md](../../process/definition/module-scripts.md)) read preferences as
their Classic counterparts do, from any hook:

```js
OB.MYMOD = OB.MYMOD || {};
(() => {
  const isActive = (preference) => OB.PropertyStore.get(preference) === 'Y';

  OB.MYMOD.Receipt = {
    // On Load Function
    onLoad(view) {
      if (!isActive('UomManagement')) {
        view.theForm.getItem('operativeQty').hide();
      }
    },

    // Client Side Validation
    onProcess(view, actionHandlerCall, clientSideValidationFail) {
      const maxLines = Number(OB.PropertyStore.get('MYMOD_MaxLines') || '100');
      const rows = view.theForm.getItem('lines').canvas.viewGrid.getSelectedRecords();
      if (rows.length > maxLines) {
        view.messageBar.setMessage(isc.OBMessageBar.TYPE_ERROR, null, OB.I18N.getLabel('MYMOD_TooManyLines', [maxLines]));
        clientSideValidationFail();
        return;
      }
      actionHandlerCall();
    },
  };
})();
```

---

## Common conversion patterns

```javascript
// Boolean (stored as "Y" / "N")
const isEnabled = OB.PropertyStore.get('MY_PREF') === 'Y';

// Number with default
const maxLines = Number(OB.PropertyStore.get('MY_PREF_NUM') || '100');

// String with default
const mode = OB.PropertyStore.get('MY_PREF_MODE') || 'standard';

// Window-scoped preference
// The backend stores it as "KEY_<windowId>"; OB.PropertyStore.get resolves
// it automatically based on the current window context.
const windowPref = OB.PropertyStore.get('MY_PREF');
```

---

## Common mistakes

### 1. Comment at the start of the script

```javascript
// ❌ This comment causes ASI → the script returns undefined → "not a function" error
// My onLoad script
async (_pd, { selectedRecords }) => { ... }

// ✅ Comments are fine inside the function body
async (_pd, { selectedRecords }) => {
  // My onLoad script
  const pref = OB.PropertyStore.get('MY_PREF');
  ...
}
```

### 2. IIFE instead of a bare function expression

```javascript
// ❌ Immediately-invoked — executeStringFunction receives the Promise, not the function
(async (_pd, { selectedRecords }) => {
  ...
})()

// ✅ Bare arrow function — executeStringFunction calls it with the right arguments
async (_pd, { selectedRecords }) => {
  ...
}
```

### 3. Numeric zero not rendered in inputs

```javascript
// ❌ React Hook Form treats numeric 0 as falsy and clears the input
return { quantity: 0 };

// ✅ Return "0" as a string to force the input to display it
return { quantity: total === 0 ? "0" : total };
```

### 4. Wrong response unwrapping in onLoad

```javascript
// callAction (from processScriptContext) returns { data: <backendResponse> }
const response = await callAction("com.mymodule.Handler", { ... });

// ❌ response is { data: { data: [...] } } — response itself is not the array
if (!Array.isArray(response)) throw new Error("No data");

// ✅ Unwrap one level
if (!Array.isArray(response?.data)) throw new Error("No data");
const lines = response.data.map(...);
```

---

## Writing preferences and reading classic messages (ETP-6356)

```javascript
// Classic signature: (name, value, windowId, noSetInServer). Stored at once for the session and, unless
// noSetInServer, for the user in the server (Property List values only, never at System level).
OB.PropertyStore.set('APRM_ShowNoDistributeMsg', 'N');

// A message that is not in the label catalog of the session, read from the server as classic does.
const text = await OB.I18N.getLabelFromServer('APRM_NoDistributeMsg');

// Process grids page their records: classic `cachedRows < totalRows` tells that records are left to load.
const partial = grid.data.cachedRows < grid.data.totalRows;
```

See [Classic interface preferences](../classic-preferences/README.md) for the endpoint and the message cache.

---

## Implementation reference

| File | Role |
|---|---|
| `utils/propertyStore.ts` | `getStoredPreferences()` · `createOBShim()` |
| `utils/functions.ts` | `executeStringFunction()` — injects context into dynamic scripts |
| `utils/processes/definition/utils.ts` | `buildProcessScriptContext()` — builds `callAction` / `callDatasource` / `callServlet` |
| `components/ProcessModal/ProcessDefinitionModal.tsx` | Injects `{ OB, callAction, ... }` for onLoad and onProcess |
