export const hideTransform = {
  versionKey: false,
  transform: (_doc, ret) => {
    delete ret._id
    return ret
  }
}

export function buildSchemaOptions(collection, { strict = false, timestamps = true, extra = {} } = {}) {
  return {
    strict,
    collection,
    timestamps,
    toJSON: hideTransform,
    toObject: hideTransform,
    ...extra
  }
}
