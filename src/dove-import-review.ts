import { controllerFields, controllerSources, doveRecordedTime, isDoveImportPlaceholder, keyControllerName, keyControllerNames, validControllerValue } from '../shared/business'
import type { ConfigurationField, DoveBatchSaveResult, DoveImportConfirmation, DovePreview, KeyControllerName } from '../shared/business'

export type DoveReviewRow = { uid: string; preview?: DovePreview; error?: string; savedId?: string }
export type DoveReviewChoice = {
  reportOnly: boolean
  allowOlder: boolean
  selections: NonNullable<DoveImportConfirmation['selections']>
  fieldSelections: NonNullable<DoveImportConfirmation['fieldSelections']>
}
export type DoveReviewField = {
  field: ConfigurationField
  current: unknown
  incoming: string
  state: 'changed' | 'placeholder' | 'unchanged' | 'invalid'
  useReport: boolean
}
const reviewFields = controllerFields.filter(field => field !== 'name')
const blockedErrors = new Set(['DRAFT_EXPIRED', 'VERSION_CONFLICT', 'MANUAL_VEHICLE_REQUIRED', 'MANUAL_BINDING_CHANGED', 'VEHICLE_SELECTION_CHANGED', 'MANUAL_VEHICLE_CONFIRMATION_REQUIRED', 'VEHICLE_DELETED', 'RECORD_NOT_FOUND', 'RECORD_ARCHIVED', 'PARENT_ARCHIVED', 'ACCESS_DISABLED'])
const manualRefreshErrors = new Set([...blockedErrors])
export const isDoveReviewRefreshError = (code: string) => blockedErrors.has(code)

function currentController(preview: DovePreview, name: KeyControllerName) {
  return preview.currentControllers.find(part => keyControllerName(part.data.name) === name)
}

export function canChooseDoveValue(state: DoveReviewField['state']) {
  return state === 'changed' || state === 'placeholder'
}

function reviewFieldState(field: ConfigurationField, current: unknown, incoming: string): DoveReviewField['state'] {
  if (validControllerValue(incoming)) return current === incoming ? 'unchanged' : 'changed'
  if (isDoveImportPlaceholder(field, incoming)) return current === incoming ? 'unchanged' : 'placeholder'
  return 'invalid'
}

export function doveReviewFields(preview: DovePreview, choice: DoveReviewChoice, name: KeyControllerName): DoveReviewField[] {
  const index = choice.selections[name]
  const source = index === undefined ? undefined : preview.parsed.controllers[index]
  if (!source || keyControllerName(source.name) !== name) return []
  const part = currentController(preview, name)
  return reviewFields.map(field => {
    const current = part?.data[field], incoming = source[field]
    const state = reviewFieldState(field, current, incoming)
    return { field, current, incoming, state, useReport: canChooseDoveValue(state) && !choice.reportOnly && Boolean(choice.fieldSelections[name]?.fields.includes(field)) }
  })
}

export function changeDoveSource(preview: DovePreview, choice: DoveReviewChoice, name: KeyControllerName, index: number): DoveReviewChoice {
  const next = { ...choice, allowOlder: false, selections: { ...choice.selections, [name]: index } }
  const fields = doveReviewFields(preview, next, name).filter(row => row.state === 'changed').map(row => row.field)
  const controllerId = currentController(preview, name)?.id ?? null
  return { ...next, fieldSelections: { ...choice.fieldSelections, [name]: { controllerId, fields } } }
}

export function selectDoveFields(choice: DoveReviewChoice, name: KeyControllerName, fields: ConfigurationField[]): DoveReviewChoice {
  const target = choice.fieldSelections[name]
  if (!target) return choice
  return { ...choice, allowOlder: false, fieldSelections: { ...choice.fieldSelections, [name]: { ...target, fields } } }
}

export function initialReviewChoice(preview: DovePreview): DoveReviewChoice {
  const sources = controllerSources(preview.parsed.controllers)
  let choice: DoveReviewChoice = { reportOnly: !preview.parsed.vin, allowOlder: false, selections: {}, fieldSelections: {} }
  for (const name of keyControllerNames) {
    const matches = sources.filter(item => keyControllerName(item.controller.name) === name)
    if (matches.length === 1) choice = changeDoveSource(preview, choice, name, matches[0].index)
  }
  return choice
}

export function clearManualDoveBinding(preview: DovePreview): DovePreview {
  return preview.parsed.vin ? preview : { ...preview, vehicle: null, currentControllers: [], manualBinding: undefined, match: 'manual-required', existingId: null }
}

export function needsOlderDoveReview(preview: DovePreview, choice: DoveReviewChoice): boolean {
  return preview.currentControllers.some(part => {
    const name = keyControllerName(part.data.name)
    return name && doveRecordedTime(preview.parsed.recordedAt) < doveRecordedTime(part.data.reportRecordedAt) && doveReviewFields(preview, choice, name).some(row => row.useReport)
  })
}

export function canReviewDoveRow(row: DoveReviewRow, time: number): boolean {
  return Boolean(!row.savedId && row.preview && (row.preview.match === 'matched' || !row.preview.parsed.vin) && (row.preview.expires > time || row.error))
}

export function canRetainDoveRow(row: DoveReviewRow, time: number): boolean {
  const preview = row.preview
  if (row.savedId || !preview || preview.match !== 'matched' || preview.expires <= time || (row.error && blockedErrors.has(row.error))) return false
  if (preview.parsed.vin) return true
  const binding = preview.manualBinding
  return Boolean(binding?.token && preview.vehicle && binding.vehicleId === preview.vehicle.id && binding.vin === preview.vehicle.data.vin)
}

export function reviewChoiceBlocked(row: DoveReviewRow, choice: DoveReviewChoice | undefined, time: number): boolean {
  if (!choice || !canRetainDoveRow(row, time)) return true
  if (choice.reportOnly) return false
  const preview = row.preview!, sources = controllerSources(preview.parsed.controllers)
  return keyControllerNames.some(name => preview.currentControllers.filter(part => keyControllerName(part.data.name) === name).length > 1)
    || Boolean(preview.parsed.vin && !choice.allowOlder && needsOlderDoveReview(preview, choice))
    || keyControllerNames.some(name => sources.some(item => keyControllerName(item.controller.name) === name) && !sources.some(item => keyControllerName(item.controller.name) === name && item.index === choice.selections?.[name]))
}

/** Called at the final import action, never when a vehicle is selected. */
export function confirmationForReview(row: DoveReviewRow, choice: DoveReviewChoice | undefined, time: number): DoveImportConfirmation | null {
  if (!choice || reviewChoiceBlocked(row, choice, time)) return null
  const preview = row.preview!, manual = !preview.parsed.vin
  const versions = Object.fromEntries(keyControllerNames.map(name => { const parts = preview.currentControllers.filter(part => keyControllerName(part.data.name) === name); return [name, parts.length === 1 ? parts[0].version : null] }))
  const fieldSelections: DoveReviewChoice['fieldSelections'] = {}
  for (const name of keyControllerNames) {
    const target = choice.fieldSelections[name]
    if (!target) continue
    const selected = doveReviewFields(preview, choice, name).filter(row => row.useReport)
    const placeholderOverrides = selected.flatMap(({ field, incoming }) => isDoveImportPlaceholder(field, incoming) ? [field] : [])
    fieldSelections[name] = { controllerId: target.controllerId, fields: selected.map(row => row.field), ...(placeholderOverrides.length > 0 && { placeholderOverrides }) }
  }
  const reportOnly = !Object.values(fieldSelections).some(slot => slot.fields.length)
  return {
    confirmed: true, reportOnly, selections: choice.selections, versions, ...(!reportOnly && { fieldSelections }),
    allowOlder: !reportOnly && (manual || choice.allowOlder) && needsOlderDoveReview(preview, choice),
    ...(manual ? { bindingToken: preview.manualBinding!.token, manualVehicleConfirmed: true } : {}),
  }
}

export function failedDoveReviewRow<T extends DoveReviewRow>(row: T, code: string): T {
  let preview = row.preview
  if (preview && !preview.parsed.vin && manualRefreshErrors.has(code)) preview = clearManualDoveBinding(preview)
  if (preview && code === 'DRAFT_EXPIRED') preview = { ...preview, expires: 0 }
  return { ...row, preview, error: code }
}

export function applyBatchSaveResults<T extends DoveReviewRow>(rows: T[], results: DoveBatchSaveResult[]): T[] {
  const byDraft = new Map(results.map(result => [result.draftId, result]))
  const key = (preview: DovePreview) => `${preview.vehicle?.id || ''}:${preview.checksum}`
  const retained = new Map(rows.flatMap(row => { const result = row.preview && byDraft.get(row.preview.id); return result?.record && row.preview ? [[key(row.preview), result.record.id] as const] : [] }))
  return rows.map(row => {
    const result = row.preview && byDraft.get(row.preview.id)
    if (result?.record) return { ...row, savedId: result.record.id, error: undefined }
    if (result?.error) return failedDoveReviewRow(row, result.error)
    const existingId = row.preview && retained.get(key(row.preview))
    return existingId && row.preview ? { ...row, preview: { ...row.preview, existingId } } : row
  })
}
