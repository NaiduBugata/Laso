import { AxiosInstance } from "axios";
import { toMinorUnits, toMajorUnits } from "@/utils/money";
import { store } from "@/redux/store";

let cachedQuoteMap = new Map<string, { token: string; quoteId: string; amountMajor: number; currencyCode: string }>();

function unwrapEnvelope(respData: any) {
  if (respData && typeof respData === "object" && "success" in respData && "data" in respData) {
    return respData.data;
  }
  return respData;
}

function mapBackendRideToConsumerRide(r: any) {
  if (!r) return null;
  const driverVehicle = r.driver?.vehicle;
  return {
    _id: r.id || r._id,
    id: r.id || r._id,
    rideId: r.id || r._id,
    rideNumber: r.rideNumber,
    status: r.statusCode ?? r.status,
    statusName: r.statusName,
    otp: r.startOtp,
    cabType: r.vehicleCategorySlug,
    vehicleSegmentId: r.vehicleCategorySlug,
    payment_type: r.paymentMethod || "cash",
    currencyCode: r.currencyCode || "BTN",
    fare: r.finalFareMinor !== undefined ? toMajorUnits(r.finalFareMinor, r.currencyCode || "BTN") : undefined,
    fareEstimate: {
      estimated_total_fare: toMajorUnits(r.finalFareMinor || r.quotedFareMinor || 0, r.currencyCode || "BTN"),
      estimated_total_distance: `${((r.estimatedDistanceMeters || 0) / 1000).toFixed(1)} km`,
      estimated_total_time: `${Math.max(1, Math.round((r.estimatedDurationSeconds || 0) / 60))} mins`,
    },
    source: {
      type: "Point",
      coordinates: [r.pickup?.latitude ?? 27.4712, r.pickup?.longitude ?? 89.6339],
      address: r.pickup?.address || "",
    },
    destination: {
      type: "Point",
      coordinates: [r.destination?.latitude ?? 27.4894, r.destination?.longitude ?? 89.6350],
      address: r.destination?.address || "",
    },
    driver_info: r.driver
      ? {
          _id: r.driver.id,
          name: r.driver.name,
          avatar: r.driver.avatarUrl || "",
          rating: r.driver.rating,
          totalRating: r.driver.totalTrips,
          languages: r.driver.languages,
          mobile: "Masked",
          countryCode: "",
          vehicleDetails: driverVehicle
            ? {
                vehicleSegmentId: driverVehicle.categorySlug,
                vehicleNum: driverVehicle.plateNumber,
                vehicleModel: driverVehicle.makeModel,
                vehicleCompany: "",
                vehicleColor: driverVehicle.color,
                vehicleImages: {},
              }
            : {},
        }
      : {},
    driver_location: r.driver?.location
      ? {
          latitude: r.driver.location.latitude,
          longitude: r.driver.location.longitude,
          coordinates: [r.driver.location.longitude, r.driver.location.latitude],
          timestamp: Date.now(),
        }
      : undefined,
    createdAt: r.requestedAt ? new Date(r.requestedAt).getTime() : Date.now(),
  };
}

export async function dispatchBackendRequest(
  api: AxiosInstance,
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  rawUrl: string,
  data: Record<string, any> = {},
  headers?: Record<string, string>,
): Promise<any> {
  const clean = rawUrl.split("?")[0].replace(/^\/+|\/+$/g, "");
  const lower = clean.toLowerCase();

  // Direct /api/v1 endpoints pass straight through
  if (
    lower.startsWith("auth/") ||
    lower.startsWith("users/") ||
    lower.startsWith("geo/") ||
    lower.startsWith("catalog/") ||
    lower.startsWith("rides") ||
    lower.startsWith("parcels") ||
    lower.startsWith("wallet") ||
    lower.startsWith("payments") ||
    lower.startsWith("promotions") ||
    lower.startsWith("ride-passes") ||
    lower.startsWith("notifications") ||
    lower.startsWith("support") ||
    lower.startsWith("storage") ||
    lower.startsWith("config/")
  ) {
    const res = await api.request({ method, url: rawUrl, data: method === "GET" || method === "DELETE" ? undefined : data, headers });
    return unwrapEnvelope(res.data);
  }

  // Legacy endpoint mappings -> unified /api/v1
  if (lower === "consumer/profile") {
    const res = method === "GET" ? await api.get("users/me") : await api.patch("users/me", data);
    const u = unwrapEnvelope(res.data);
    return { status: true, data: u };
  }

  if (lower === "consumer/history") {
    const pageMatch = rawUrl.match(/[?&]page=(\d+)/i);
    const pageNum = pageMatch ? Number(pageMatch[1]) : 1;
    const limitNum = 20;
    const res = await api.get(`rides?page=${pageNum}&limit=${limitNum}`);
    const d = unwrapEnvelope(res.data);
    const items = (d?.items || []).map((r: any) => {
      const currency = r.currencyCode || "BTN";
      const totalFare = toMajorUnits(r.finalFareMinor ?? r.quotedFareMinor ?? 0, currency);
      const distKm = ((r.estimatedDistanceMeters || 0) / 1000).toFixed(1);
      const mins = Math.max(1, Math.round((r.estimatedDurationSeconds || 0) / 60));
      return {
        id: String(r.id || r._id),
        _id: String(r.id || r._id),
        route_path: "",
        source: {
          address: r.pickup?.address || "",
          coordinates: { latitude: Number(r.pickup?.latitude ?? 27.4712), longitude: Number(r.pickup?.longitude ?? 89.6339) },
        },
        destination: {
          address: r.destination?.address || "",
          coordinates: { latitude: Number(r.destination?.latitude ?? 27.4894), longitude: Number(r.destination?.longitude ?? 89.635) },
        },
        vehicle_details: {
          name: r.vehicleCategorySlug || "Mini",
          number: r.driver?.vehicle?.plateNumber || "—",
          color: r.driver?.vehicle?.color || "",
          segment_name: r.vehicleCategorySlug || "laso-mini",
          segment_image: "",
        },
        status: String(r.statusName || r.statusCode || "COMPLETED"),
        statusCode: r.statusCode,
        payment_mode: r.paymentMethod || "cash",
        currencyCode: currency,
        fare_estimate: {
          total_distance: `${distKm} km`,
          total_time: `${mins} mins`,
          total_payment: `${currency === "INR" ? "₹" : "Nu."} ${totalFare.toFixed(2)}`,
        },
        fare_details: {
          actual_time_taken: `${mins} mins`,
          actual_distance_covered: `${distKm} km`,
          base_fare: `${currency === "INR" ? "₹" : "Nu."} ${toMajorUnits(r.quotedFareMinor ?? 0, currency).toFixed(2)}`,
          total_fare: `${currency === "INR" ? "₹" : "Nu."} ${totalFare.toFixed(2)}`,
          platform_fee: `${currency === "INR" ? "₹" : "Nu."} ${toMajorUnits(r.platformFeeMinor ?? 0, currency).toFixed(2)}`,
          driver_cut: `${currency === "INR" ? "₹" : "Nu."} ${toMajorUnits(r.driverCutMinor ?? 0, currency).toFixed(2)}`,
        },
        created_on: r.requestedAt || r.createdAt || new Date().toISOString(),
        driver_info: r.driver || null,
      };
    });
    const total = Number(d?.total ?? items.length);
    const lastPage = Math.max(1, Math.ceil(total / limitNum));
    return {
      success: true,
      status: true,
      data: {
        data: items,
        last_page: lastPage,
        current_page: pageNum,
        total,
      },
    };
  }

  if (lower === "consumer/active-region") {
    const res = await api.get("geo/regions");
    return { status: true, data: unwrapEnvelope(res.data) };
  }

  if (lower === "consumer/get-promocode") {
    const res = await api.get("promotions");
    return { status: true, data: unwrapEnvelope(res.data) };
  }

  if (lower.startsWith("consumer/get-support-reasons")) {
    const typePart = clean.split("/")[2];
    const res = await api.get(`support/reasons${typePart ? `?type=${typePart}` : ""}`);
    const list = unwrapEnvelope(res.data) || [];
    const dict: Record<string, string> = {};
    for (const item of list) {
      dict[item.id || item.code] = item.label;
    }
    return { status: true, data: dict };
  }

  if (lower === "consumer/create-support-request") {
    const res = await api.post("support/tickets", {
      subject: data.subject || data.category || "Support Request",
      description: data.description || data.message || "",
      rideId: data.rideId || data.ride_id,
      category: data.category || "general",
    });
    return { status: true, data: unwrapEnvelope(res.data) };
  }

  if (lower === "consumer/get-vehicle-segment" || lower === "ride/getnearbydrivers") {
    const locState = store.getState().location;
    const pickupLat = data.source?.latitude ?? locState?.pickupLocation?.latitude ?? 27.4712;
    const pickupLng = data.source?.longitude ?? locState?.pickupLocation?.longitude ?? 89.6339;
    const destLat = data.destination?.latitude ?? locState?.dropLocation?.latitude ?? 27.4894;
    const destLng = data.destination?.longitude ?? locState?.dropLocation?.longitude ?? 89.6350;
    const rideType = Number(data.request_type) || 10;

    const [quoteRes, driversRes] = await Promise.all([
      api.post("rides/quotes", {
        pickupLatitude: pickupLat,
        pickupLongitude: pickupLng,
        pickupAddress: locState?.pickupLocation?.address || "Pickup",
        destinationLatitude: destLat,
        destinationLongitude: destLng,
        destinationAddress: locState?.dropLocation?.address || "Destination",
        rideType,
      }),
      api.get(`geo/nearby-drivers?latitude=${pickupLat}&longitude=${pickupLng}`).catch(() => ({ data: { data: [] } })),
    ]);

    const qData = unwrapEnvelope(quoteRes.data);
    const nearby = unwrapEnvelope(driversRes.data) || [];
    const quotes = qData?.quotes || [];

    const fareEstimates = quotes.map((q: any) => {
      const amountMajor = toMajorUnits(q.finalFareMinor, q.currencyCode || "BTN");
      cachedQuoteMap.set(q.vehicleCategorySlug, {
        token: q.fareQuoteToken,
        quoteId: q.quoteId,
        amountMajor,
        currencyCode: q.currencyCode || "BTN",
      });
      return {
        segment_id: q.vehicleCategorySlug,
        _id: q.vehicleCategorySlug,
        name: q.displayName,
        taxiname: q.displayName,
        estimated_total_fare: amountMajor,
        currencyCode: q.currencyCode || "BTN",
        distance: `${(q.distanceMeters / 1000).toFixed(1)} km`,
        duration: `${Math.max(1, Math.round(q.durationSeconds / 60))} mins`,
        eta: "5 mins",
        fareQuoteToken: q.fareQuoteToken,
        quoteId: q.quoteId,
      };
    });

    if (lower === "consumer/get-vehicle-segment") {
      return { status: true, data: fareEstimates };
    }
    return {
      success: true,
      drivers: nearby,
      fare_estimates: fareEstimates,
      region: qData?.region,
    };
  }

  if (lower === "ride/requestride") {
    const catSlug = String(data.cab_id || "laso-mini").toLowerCase();
    const cachedQuote = cachedQuoteMap.get(catSlug);
    if (!cachedQuote) {
      throw new Error("Fare quote expired. Please refresh fare estimates before booking.");
    }
    const res = await api.post(
      "rides",
      {
        fareQuoteToken: data.fareQuoteToken || cachedQuote.token,
        vehicleCategorySlug: catSlug,
        rideType: Number(data.request_type) || 10,
        paymentMethod: data.payment_type || "cash",
        promoCode: data.promoCode,
      },
      { headers: { "Idempotency-Key": data.idempotencyKey || `ride-${cachedQuote.quoteId}` } },
    );
    const created = unwrapEnvelope(res.data);
    const mapped = mapBackendRideToConsumerRide(created);
    return { success: true, message: "Ride requested", data: mapped };
  }

  if (lower.startsWith("ride/") && clean.split("/").length === 2) {
    const rideId = clean.split("/")[1];
    const res = await api.get(`rides/${rideId}`);
    return { success: true, rideDetails: mapBackendRideToConsumerRide(unwrapEnvelope(res.data)) };
  }

  if (lower === "ride/cancelride") {
    const rideId = data.rideId || data.ride_id || data._id;
    const res = await api.post(`rides/${rideId}/cancel`, { reasonCode: data.cancellation_id || data.reason || "CHANGE_PLANS" });
    return { success: true, data: mapBackendRideToConsumerRide(unwrapEnvelope(res.data)) };
  }

  if (lower === "ride/checkcouponstatus") {
    const rawAmount = Number(data.amount ?? data.fare ?? 100);
    const res = await api.post("promotions/validate", {
      code: data.coupon_id || data.code,
      quotedFareMinor: toMinorUnits(rawAmount, data.currencyCode || "BTN"),
    });
    const out = unwrapEnvelope(res.data);
    return {
      valid: out.valid,
      discount: toMajorUnits(out.discountMinor || 0, data.currencyCode || "BTN"),
      discount_type: 1,
      message: out.valid ? "Promo code applied" : out.reason || "Invalid promo code",
    };
  }

  if (lower === "ride/estimatedestinationchange") {
    const dest = data.destination || [];
    const lat = Number(dest[0] ?? data.latitude);
    const lng = Number(dest[1] ?? data.longitude);
    const res = await api.post(`rides/${data.rideId}/destination-change/estimate`, {
      latitude: lat,
      longitude: lng,
      address: data.address || "Updated destination",
    });
    const d = unwrapEnvelope(res.data);
    return {
      success: true,
      data: {
        estimate_id: JSON.stringify({ rideId: data.rideId, latitude: lat, longitude: lng, address: data.address || "Updated destination" }),
        fare: {
          estimated_total_fare: toMajorUnits(d.estimatedFareMinor, d.currencyCode || "BTN"),
          distance: `${(d.distanceMeters / 1000).toFixed(1)} km`,
          duration: `${Math.max(1, Math.round(d.durationSeconds / 60))} mins`,
        },
      },
    };
  }

  if (lower === "ride/destinationchange") {
    const parsed = typeof data.estimate_id === "string" ? JSON.parse(data.estimate_id) : data;
    const res = await api.post(`rides/${parsed.rideId}/destination-change`, {
      latitude: parsed.latitude,
      longitude: parsed.longitude,
      address: parsed.address,
    });
    const mapped = mapBackendRideToConsumerRide(unwrapEnvelope(res.data));
    return {
      success: true,
      data: {
        fare: mapped?.fareEstimate,
        ride: mapped,
      },
    };
  }

  if (lower === "consumer/review-ride") {
    const rideId = data.rideId || data.ride_id;
    const res = await api.post(`rides/${rideId}/review`, {
      rating: Number(data.rating),
      comment: data.review || data.comment || "",
    });
    return { status: true, data: unwrapEnvelope(res.data) };
  }

  if (lower === "consumer/get-geocode") {
    if (String(data.action || "").toLowerCase() === "autocomplete") {
      const res = await api.get(`geo/places/autocomplete?query=${encodeURIComponent(data.address || data.input || "")}`);
      const items = unwrapEnvelope(res.data) || [];
      return {
        status: true,
        data: items.map((p: any) => ({
          place_id: p.placeId,
          description: `${p.name}, ${p.address}`,
          structured_formatting: { main_text: p.name, secondary_text: p.address },
          latitude: p.latitude,
          longitude: p.longitude,
        })),
      };
    }
    const [lat, lng] = String(data.latlang || data.latlng || "27.4712,89.6339").split(",").map(Number);
    const res = await api.get(`geo/geocode/reverse?latitude=${lat}&longitude=${lng}`);
    const rev = unwrapEnvelope(res.data);
    return { status: true, data: [{ formatted_address: rev.address, geometry: { location: { lat, lng } } }] };
  }

  if (lower === "provider/vehicles/get-request-type") {
    const res = await api.get("catalog/categories");
    const cat = unwrapEnvelope(res.data);
    const serviceCats: any[] = Array.isArray(cat?.serviceCategories) ? cat.serviceCategories : [];
    const seen = new Set<number>();
    const rideTypes = serviceCats
      .filter(
        (sc) =>
          sc.isActive !== false &&
          sc.commercialRulesApproved !== false &&
          sc.rideTypeCode !== null &&
          sc.rideTypeCode !== undefined &&
          sc.slug !== "parcel",
      )
      .map((sc) => ({
        id: Number(sc.rideTypeCode),
        name: String(sc.name || "Daily Ride"),
        slug: String(sc.slug || "daily"),
      }))
      .filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
    return rideTypes.length > 0 ? rideTypes : [{ id: 10, name: "Daily Ride", slug: "daily" }];
  }

  const fallbackRes = await api.request({ method, url: clean, data: method === "GET" ? undefined : data, headers });
  return unwrapEnvelope(fallbackRes.data);
}
