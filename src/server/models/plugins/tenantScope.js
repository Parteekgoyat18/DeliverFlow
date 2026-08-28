const GUARDED_QUERY_OPS = [
  "find",
  "findOne",
  "findOneAndUpdate",
  "findOneAndDelete",
  "findOneAndReplace",
  "countDocuments",
  "updateOne",
  "updateMany",
  "deleteOne",
  "deleteMany",
];

/**
 * Layer 3 of the multi-tenancy defense (PROGRESS.md architecture decision #7).
 * Layers 1-2 (resolveTenant middleware, BaseTenantService) come in Phase 1 —
 * this plugin is the backstop that throws if either of those is ever bypassed
 * or buggy: any query against a tenant-scoped model without businessId in
 * its filter is refused outright, rather than silently returning
 * cross-tenant data.
 */
export function tenantScope(schema) {
  // Mongoose 9 (Kareem 3.x) pre-hooks are no longer callback-style — a hook
  // signals failure by throwing/rejecting, not by calling `next(err)`.
  function guardQuery() {
    const filter = this.getFilter();
    if (!filter || !filter.businessId) {
      throw new Error(
        `Refusing to run "${this.op}" on "${this.model.modelName}" without a businessId filter.`
      );
    }
  }

  GUARDED_QUERY_OPS.forEach((op) => schema.pre(op, guardQuery));

  schema.pre("aggregate", function guardAggregate() {
    const firstStage = this.pipeline()[0];
    if (!firstStage || !firstStage.$match || !firstStage.$match.businessId) {
      throw new Error(
        "Refusing to run aggregate without a leading $match businessId stage."
      );
    }
  });
}
