/**
 * JSON Schema (2020-12) describing a valid data contract file. This is the
 * single source of truth; `schemas/contract.schema.json` is a committed mirror
 * (kept identical by a test) so the schema can also be consumed by editors.
 */
export const CONTRACT_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://github.com/Yakitori197/yolab-data-contract-guard/contract.schema.json',
  title: 'YoLab Data Contract',
  type: 'object',
  additionalProperties: false,
  required: ['version', 'datasets'],
  properties: {
    version: { type: 'integer', const: 1 },
    datasets: {
      type: 'array',
      minItems: 1,
      maxItems: 100,
      items: { $ref: '#/$defs/dataset' },
    },
  },
  $defs: {
    dataset: {
      type: 'object',
      additionalProperties: false,
      required: ['name', 'format', 'columns'],
      properties: {
        name: { type: 'string', minLength: 1, maxLength: 200 },
        path: { type: 'string', maxLength: 1000 },
        format: { enum: ['csv', 'json', 'ndjson'] },
        delimiter: { type: 'string', minLength: 1, maxLength: 4 },
        encoding: { type: 'string', maxLength: 40 },
        allowAdditionalColumns: { type: 'boolean' },
        enforceColumnOrder: { type: 'boolean' },
        rowCountDriftThreshold: { type: 'number', minimum: 0, maximum: 1 },
        columns: {
          type: 'array',
          minItems: 1,
          maxItems: 500,
          items: { $ref: '#/$defs/column' },
        },
      },
    },
    column: {
      type: 'object',
      additionalProperties: false,
      required: ['name'],
      properties: {
        name: { type: 'string', minLength: 1, maxLength: 200 },
        type: {
          enum: [
            'string',
            'integer',
            'number',
            'boolean',
            'date',
            'datetime',
            'null',
            'object',
            'array',
            'mixed',
          ],
        },
        required: { type: 'boolean' },
        nullable: { type: 'boolean' },
        unique: { type: 'boolean' },
        allowedValues: {
          type: 'array',
          items: { type: ['string', 'number', 'boolean'] },
          maxItems: 1000,
        },
        min: { type: 'number' },
        max: { type: 'number' },
        pattern: { type: 'string', maxLength: 200 },
        description: { type: 'string', maxLength: 2000 },
      },
    },
  },
};

