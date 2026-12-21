import { Alert, Checkbox, Select, Table, Tabs, Tag } from 'antd'
import { controllerSources, keyControllerName, keyControllerNames } from '../shared/business'
import type { ConfigurationField, DovePreview, KeyControllerName } from '../shared/business'
import { canChooseDoveValue, changeDoveSource, doveReviewFields, needsOlderDoveReview, selectDoveFields } from './dove-import-review'
import type { DoveReviewChoice } from './dove-import-review'
import { translateBusiness } from './business-i18n'
import type { Language } from './i18n'

type Props = {
  preview: DovePreview
  choice: DoveReviewChoice
  language: Language
  disabled: boolean
  onChange: (update: Partial<DoveReviewChoice>) => void
}

function valueCell(value: unknown) {
  return <span className="preserve-text">{value === '' || value == null ? '—' : String(value)}</span>
}

export default function DoveControllerReview({ preview, choice, language, disabled, onChange }: Props) {
  const text = translateBusiness(language)
  const sources = controllerSources(preview.parsed.controllers)
  const groups = keyControllerNames.map(name => {
    const parts = preview.currentControllers.filter(part => keyControllerName(part.data.name) === name)
    const observations = sources.filter(item => keyControllerName(item.controller.name) === name)
    const fields = doveReviewFields(preview, choice, name)
    const differences = parts.length > 1 ? [] : fields.filter(row => canChooseDoveValue(row.state))
    return { name, parts, observations, fields, differences }
  })
  const unresolved = groups.filter(group => group.observations.length > 1 && choice.selections?.[group.name] === undefined)
  const differences = groups.flatMap(group => group.differences)
  const updates = differences.filter(row => row.useReport).length

  function chooseField(name: KeyControllerName, field: ConfigurationField, useReport: boolean) {
    const selected = choice.fieldSelections[name]?.fields || []
    onChange(selectDoveFields(choice, name, useReport ? [...selected, field] : selected.filter(key => key !== field)))
  }

  return <>
    {groups.some(group => group.parts.length > 1) && <Alert type="warning" showIcon title={text('duplicateControllerRecords')} />}
    {unresolved.length > 0 && <Alert type="warning" showIcon title={text('controllerSourceConflict')} description={unresolved.map(group => group.name).join(', ')} />}
    {differences.length > 0 ? <details className="dove-change-summary" open>
      <summary>{text('doveChangeSummary')} <span role="status">{text('doveWillUpdate')}: {updates} · {text('keepCurrentValue')}: {differences.length - updates}</span></summary>
      {groups.filter(group => group.differences.length > 0).map(group =>
        <section key={group.name} aria-label={group.name}>
          <h4>{group.name} {group.parts.length === 0 && group.differences.some(row => row.useReport) && <Tag>{text('doveNewController')}</Tag>}</h4>
          <Table rowKey="field" dataSource={group.differences} size="small" pagination={false} tableLayout="fixed" columns={[
            { title: text('doveField'), render: (_, row) => text(row.field) },
            { title: text('currentValue'), render: (_, row) => valueCell(row.current) },
            { title: text('reportValue'), render: (_, row) => valueCell(row.incoming) },
            { title: text('doveDecision'), render: (_, row) => text(row.useReport ? 'doveWillUpdate' : 'keepCurrentValue') },
          ]} />
        </section>
      )}
    </details> : <p role="status" className="muted">{text('doveNoUpdates')}</p>}
    <Tabs items={groups.map(({ name, observations, parts, fields }) => ({
      key: name, label: name, children: observations.length === 0 ? <Tag>{text('controllerNotReported')}</Tag> : <>
        <Select className="dove-import-source" aria-label={`${text('source')} ${name}`} placeholder={text('chooseControllerSource')}
          value={choice.selections?.[name]} disabled={disabled || observations.length === 1} onChange={index => onChange(changeDoveSource(preview, choice, name, index))}
          options={observations.map(({ controller, index }) => ({ value: index, label: `${controller.name} · ${controller.network} · ${controller.serial || '—'} · ${controller.software || '—'} · #${index + 1}` }))} />
        {parts.length <= 1 && fields.length > 0 && <Table rowKey="field" size="small" pagination={false} scroll={{ x: 590 }}
          dataSource={[{ field: 'name' as const, current: name, incoming: name, state: 'unchanged' as const, useReport: false }, ...fields]}
          columns={[
            { title: text('doveUseReportValue'), width: '38%', render: (_, row) => {
              const field = row.field
              if (field === 'name' || !canChooseDoveValue(row.state)) return text(field)
              return <Checkbox checked={row.useReport} disabled={disabled} aria-label={`${text('doveUseReportValue')} · ${name} · ${text(field)}`}
                onChange={event => chooseField(name, field, event.target.checked)}>{text(field)}</Checkbox>
            } },
            { title: text('currentValue'), width: '30%', render: (_, row) => valueCell(row.current) },
            { title: text('reportValue'), render: (_, row) => <>{valueCell(row.incoming)} {row.state === 'invalid' && <Tag>{text('keepCurrentValue')}</Tag>}{row.state === 'placeholder' && <Tag>{text('doveReportPlaceholder')}</Tag>}</> },
          ]} />}
      </>,
    }))} />
    {needsOlderDoveReview(preview, choice) && <Alert type="warning" showIcon title={text('olderReport')} description={!preview.parsed.vin ? text('manualOlderFinalNotice') :
      <Checkbox checked={choice.allowOlder} disabled={disabled} onChange={event => onChange({ allowOlder: event.target.checked })}>{text('confirmOlderReport')}</Checkbox>} />}
  </>
}
