
# Ride API & Socket Event Documentation

---

## 1. Request Ride

### 1.1 Daily Ride Request - API Response

```json
{
    "success": true,
    "message": "Ride requested successfully",
    "data": {
        "source": {
            "type": "Point",
            "coordinates": [
                26.9027128,
                75.7091951
            ],
            "address": "WP35+3MV, Shiv Vihar, Maa Hinglaj Nagar, Lalarpura, Jaipur, Rajasthan 302021, India",
            "city": "Jaipur"
        },
        "destination": {
            "type": "Point",
            "coordinates": [
                26.9061643,
                75.7344336
            ],
            "address": "Mall Of Jaipur, Gandhi Path West, B Block, Vaishali Nagar, Jaipur, Rajasthan, India",
            "city": "Jaipur"
        },
        "cabType": "Prime Sedan",
        "cab_id": "6819ea21d347b45dec098376",
        "payment_type": "cash",
        "request_type": 10,
        "rideId": "685bcb4ef8d2fb37ed3f93a7",
        "status": 12,
        "fareEstimate": {
            "estimated_total_fare": 154,
            "estimated_total_time": "8 mins",
            "estimated_total_distance": "2.8 km"
        }
    }
}
```

### 1.2 Pool Ride Request - API Response

```json
{
  "success": true,
  "message": "pool ride requested successfully",
  "data": {
    "rideId": ride._id,
    "source": {
      "coordinates": reverseCoordinates(ride?.source?.coordinates),
      "address": ride?.source?.address
    },
    "destination": {
      "coordinates": reverseCoordinates(ride?.destination?.coordinates)
    },
    "cabType": ride.cabType,
    "status": ride.status,
    "ride_type": RIDE_TYPE.POOL,
    "fareEstimate": {
      "estimated_total_fare": fareEstimate?.estimated_total_fare,
      "distance": fareEstimate?.distance,
      "duration": fareEstimate?.duration,
      "estimated_total_time": fareEstimate?.duration.toString(),
      "estimated_total_distance": fareEstimate?.distance.toString()
    }
  }
}
```

---

## 2. Ride Accepted

### 2.1 Daily Ride Accepted - Socket Response (`rideStatus`)

```json
{
  "success": true,
  "message": "Ride accepted",
  "data": {
    "driver_info": { ... },
    "source": { ... },
    "destination": { ... },
    "cabType": rideDetails?.vehicle_details?.vehicleName,
    "status": rideDetails?.status,
    "payment_type": rideDetails?.payment_type,
    "fareEstimate": { ... },
    "otp": otp,
    "share_link": "${process.env.BASE_URL}/ride/track-ride/${rideDetails?._id}/${trackingToken}"
  },
  "isForUser": true
}
```

### 2.2 Pool Ride Accepted - Socket Response (`rideStatus`)

```json
{
  "success": true,
  "message": "Ride accepted",
  "data": {
    ... similar to Daily Ride ...
  }
}
```

---

## 3. Ride Not Accepted - Socket Response (`rideStatus`)

```json
{
  "success": false,
  "message": "No drivers accepted the pool ride",
  "data": {
    "rideId": ride._id,
    "status": RIDE_STATUS_CODES.CANCELLED,
    "cancellation_reason": "No drivers accepted the ride"
  },
  "isForUser": true
}
```

---

## 4. Cancel Ride

### 4.1 Cancelled by User - API Response

```json
{
  "success": true,
  "message": "Ride cancelled successfully",
  "status": type
}
```

### 4.2 Cancelled by Driver - Socket Response (`rideStatus`)

```json
{
  "success": true,
  "message": "Ride cancelled by driver",
  "status": 11,
  "data": {
    "vehicle_details": {
      "numberPlate": "RJ36SB4064",
      "vehicleName": "MARUTI SUZUKI DZIRE",
      "color": "White",
      "segment_type": "6819ea20d347b45dec098374"
    },
    "user_info": {
      "name": "Karan Singh",
      "avatar": "https://avatar.iran.liara.run/public/boy",
      "mobile": "9664483636"
    },
    ...
  }
}
```

---

## 5. OTP Verification - Socket Response (`RideOtp`)

```json
{
  "success": true,
  "message": "Otp verified successfully",
  "rideId": "685934e49aec7f387fa3ae4b",
  "share_link": "https://nodestg.ktscab.comx/ride/track-ride/685934e49aec7f387fa3ae4b/3a30a70ebd6fe4b2390d98ab5bbe465f"
}
```

---

## 6. Ride Completion

### 6.1 Complete Daily Ride - Socket Response (`completeRide`)

```json
{
  "success": true,
  "message": "Ride completed successfully",
  "data": {
    "actualFare": {
      "estimated_total_fare": 289,
      "base_fare": 276,
      "distance": 2.543,
      "duration": 4,
      "totalFare": 289,
      "platformFee": 10
    }
  }
}
```

### 6.2 Complete Pool Ride - Socket Response (`COMPLETE_POOL_RIDE`)

```json
{
  "success": true,
  "message": "Pool ride completed successfully",
  "data": {
    "poolGroupId": updatedRide?.poolGroupId,
    ...
  }
}
```

---

## 7. getLiveRide - Socket Response (`getLiveRide`)

```json
{
  "success": true,
  "message": "driver location found",
  "data": {
    "rideId": driver_busy.rideId,
    "location": lastLocation?.location,
    "driverId": locationWithTimestamp.driverId,
    "segmentId": driver_busy?.segmentId
  }
}
```

---

## 8. GetUserRides - Socket Response (`getUserRides`)

```json
{
  "success": true,
  "message": "User rides retrieved successfully",
  "data": [
    {
      "_id": "68593aa89aec7f387fa3af63",
      ...
    }
  ]
}
```

---

## 9. Chat Messages

### 9.1 Send Chat Message - Socket Event (`sendChatMessage`)

```json
{
  "rideId": "68593aa89aec7f387fa3af63",
  "message": "did you recieved it hhh ?"
}
```

### 9.2 Receive Chat Message - Socket Response (`receiveChatMessage`)

```json
{
  "success": true,
  "data": {
    "senderId": "67855e192d542f650207aef5",
    ...
  }
}
```

### 9.3 Get Chat History - Socket Response (`getChatHistory`)

```json
{
  "success": true,
  "data": [
    {
      "senderId": "67855e192d542f650207aef5",
      ...
    }
  ]
}
```

---

**End of Document**
