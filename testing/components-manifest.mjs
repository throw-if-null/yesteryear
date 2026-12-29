// The documented capability of every public component subpath, in one place so the registries
// that consume it cannot drift from the package: `pack.test.mjs` probes the packed tarball with
// it, and `src/index.test.mjs` asserts its keys against the package.json `exports` map, so a new
// controller subpath that does not register here fails the guard every family pull request runs.
// A new subpath or export adds itself here, or both guards fail.
export const COMPONENTS = {
  'alert-dialog': { values: ['createAlertDialog'], types: ['AlertDialogHandle'] },
  'code-block': { values: ['createCodeBlock'], types: ['CodeBlockHandle'] },
  'combobox': { values: ['createCombobox'], types: ['ComboboxChangeDetail', 'ComboboxHandle', 'ComboboxOptions', 'ComboboxPlacement'] },
  'dialog': { values: ['createDialog'], types: ['DialogHandle', 'DialogOptions'] },
  'docked-panel': {
    values: ['createDockedPanel'],
    types: ['DockedPanelCloseRequestDetail', 'DockedPanelHandle', 'DockedPanelOptions'],
  },
  'dropdown-menu': {
    values: ['createDropdownMenu'],
    types: ['DropdownMenuChangeDetail', 'DropdownMenuHandle', 'DropdownMenuOptions', 'DropdownMenuPlacement'],
  },
  'file-upload': {
    values: ['createFileUpload'],
    types: ['FileUploadChangeDetail', 'FileUploadHandle', 'FileUploadOptions'],
  },
  'markdown-editor': { values: ['createMarkdownEditor'], types: ['MarkdownEditorHandle', 'MarkdownEditorOptions'] },
  'password-input': { values: ['createPasswordInput'], types: ['PasswordInputHandle'] },
  'popover': { values: ['createPopover'], types: ['PopoverHandle', 'PopoverOptions', 'PopoverPlacement'] },
  'select': { values: ['createSelect'], types: ['SelectChangeDetail', 'SelectHandle', 'SelectOptions', 'SelectPlacement'] },
  'sheet': { values: ['createSheet'], types: ['SheetHandle', 'SheetOptions'] },
  'slider': { values: ['createSlider'], types: ['SliderHandle'] },
  'table-of-contents': { values: ['createTableOfContents'], types: ['TableOfContentsHandle', 'TableOfContentsOptions'] },
  'tag-input': { values: ['createTagInput'], types: ['TagInputChangeDetail', 'TagInputHandle', 'TagInputOptions'] },
  'toast': {
    values: ['createToastManager'],
    types: ['ToastManagerHandle', 'ToastManagerOptions', 'ToastOptions', 'ToastRef'],
  },
  'toggle': { values: ['createToggle'], types: ['ToggleChangeDetail', 'ToggleHandle'] },
  'toggle-group': {
    values: ['createToggleGroup'],
    types: ['ToggleGroupChangeDetail', 'ToggleGroupHandle', 'ToggleGroupOptions'],
  },
  'toolbar': { values: ['createToolbar'], types: ['ToolbarHandle', 'ToolbarOptions'] },
  'tooltip': {
    values: ['createTooltip', 'createTooltipGroup'],
    types: ['TooltipGroup', 'TooltipGroupOptions', 'TooltipHandle', 'TooltipOptions', 'TooltipPlacement'],
  },
}
