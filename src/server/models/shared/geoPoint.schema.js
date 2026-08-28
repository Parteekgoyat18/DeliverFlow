import mongoose from "mongoose";

/**
 * GeoJSON Point, reused wherever a location can be captured (proof of
 * delivery, delivery-attempt location, addresses). Not required by default —
 * callers decide whether a given field needs coordinates.
 */
export const geoPointSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["Point"], default: "Point" },
    coordinates: {
      type: [Number], // [longitude, latitude]
      validate: {
        validator: (value) => Array.isArray(value) && value.length === 2,
        message: "coordinates must be [longitude, latitude]",
      },
    },
  },
  { _id: false }
);
