const express = require("express");
const { createClient } = require("@supabase/supabase-js");
const serverless = require("serverless-http");
const sha256 = require("crypto-js/sha256");
const axios = require("axios");
const cors = require("cors");
const { body, validationResult } = require("express-validator");
const winston = require("winston");
require("dotenv").config();

// Configure Winston logger
const logger = winston.createLogger({
  level: "info",
  format: winston.format.json(),
  defaultMeta: { service: "payment-service" },
  transports: [new winston.transports.Console()],
});

const app = express();

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cors()); // Add this line to enable CORS for all routes

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

async function insertDataIntoMainTable(dataSet, code) {
  try {
    const { data, error } = await supabase
      .from("Dandiya-event-paid")
      .insert([
        {
          user_id: dataSet.user_id,
          merchant_transaction_id: dataSet.merchant_transaction_id,
          phone_number: dataSet.phone_number,
          first_name: dataSet.first_name,
          last_name: dataSet.last_name,
          email: dataSet.email,
          address: dataSet.address,
          sub_total: dataSet.subtotal,
          group_count: dataSet.group_count,
          family_count: dataSet.family_count,
          couple_count: dataSet.couple_count,
          stag_count: dataSet.stag_count,
          payment_status: code,
        },
      ])
      .select();

    if (error) {
      logger.error("Error inserting form data:", error);
      throw error;
    }
    logger.info("Form data inserted:", data);
    return data;
  } catch (error) {
    logger.error("Error in insertDataIntoMainTable:", error);
    throw error;
  }
}

async function insertDataIntoDummyTable(formData) {
  try {
    logger.info("Received form data:", formData);

    const { data, error } = await supabase
      .from("Dandiya-event-unpaid")
      .insert([
        {
          user_id: formData.userId,
          merchant_transaction_id: formData.merchantTransactionId,
          phone_number: formData.phoneNumber,
          first_name: formData.firstName,
          last_name: formData.lastName,
          email: formData.email,
          address: formData.address,
          subtotal: formData.ticketInfo.subtotal,
          group_count: formData.ticketInfo.GroupCount,
          family_count: formData.ticketInfo.FamilyCount,
          couple_count: formData.ticketInfo.CoupleCount,
          stag_count: formData.ticketInfo.StagCount,
        },
      ])
      .select();

    if (error) {
      logger.error("Error inserting form data:", error);
      throw error;
    }
    logger.info("Form data inserted:", data);
    return data;
  } catch (error) {
    logger.error("Error in insertDataIntoDummyTable:", error);
    throw error;
    //res.status(500).json({ error: "An error occurred" });
  }
}

app.post(
  "/api/initiatePayment",
  [
    body("userId").isString().notEmpty(),
    body("merchantTransactionId").isString().notEmpty(),
    body("phoneNumber").isMobilePhone(),
    body("ticketInfo.subtotal").isNumeric(),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const formPayload = req.body;
      logger.info("formPayLoad->", formPayload);

      await insertDataIntoDummyTable(formPayload);

      const MERCHANT_ID = process.env.VITE_MERCHANT_ID;
      const PHONE_PE_HOST_URL = process.env.VITE_PHONE_PE_HOST_URL;
      const SALT_INDEX = process.env.VITE_SALT_INDEX;
      const SALT_KEY = process.env.VITE_SALT_KEY;

      const phonepePayLoad = {
        merchantId: MERCHANT_ID,
        merchantTransactionId: formPayload.merchantTransactionId,
        merchantUserId: formPayload.userId,
        amount: formPayload.ticketInfo.subtotal * 100,
        redirectUrl: `${process.env.VITE_WEB_BACKEND_URL}/payment/redirect`,
        redirectMode: "POST",
        callbackUrl: `${process.env.VITE_WEB_BACKEND_URL}/payment/validate/${formPayload.merchantTransactionId}`,
        mobileNumber: formPayload.phoneNumber,
        paymentInstrument: {
          type: "PAY_PAGE",
        },
      };

      logger.info("phonepePayLoad->", phonepePayLoad);

      const bufferObj = Buffer.from(JSON.stringify(phonepePayLoad), "utf8");
      const base64EncodedPayload = bufferObj.toString("base64");

      const string = base64EncodedPayload + "/pg/v1/pay" + SALT_KEY;
      const sha256_val = sha256(string);
      const xVerifyChecksum = sha256_val + "###" + SALT_INDEX;

      const response = await axios.post(
        `${PHONE_PE_HOST_URL}/pg/v1/pay`,
        { request: base64EncodedPayload },
        {
          headers: {
            "Content-Type": "application/json",
            "X-VERIFY": xVerifyChecksum,
            accept: "application/json",
          },
        },
      );

      logger.info("response->", JSON.stringify(response.data));
      res
        .status(200)
        .json({ url: response.data.data.instrumentResponse.redirectInfo.url });
    } catch (error) {
      logger.error("Error in /api/initiatePayment:", error);
      res
        .status(500)
        .json({ error: "An error occurred while processing your request" });
    }
  },
);

app.post("/payment/redirect", async (req, res) => {
  logger.info("Payment redirect received:", req.body);
  try {
    const { data, error } = await supabase
      .from("Dandiya-event-unpaid")
      .select("*")
      .eq("merchant_transaction_id", `${req.body.transactionId}`);

    if (error) {
      throw error;
    }

    if (data && data.length > 0 && req.body.code === "PAYMENT_SUCCESS") {
      logger.info("Row found:", data[0]);
      await insertDataIntoMainTable(data[0], req.body.code);
    } else {
      logger.info("Row not found or payment unsuccessful");
    }

    if (req.body.code === "PAYMENT_SUCCESS") {
      res.redirect(`${process.env.VITE_WEB_URL}/success`);
    } else {
      res.redirect(`${process.env.VITE_WEB_URL}/failure`);
    }
  } catch (error) {
    logger.error("Error in /payment/redirect:", error);
    res
      .status(500)
      .json({
        error: "An error occurred while processing the payment redirect",
      });
  }
});

app.post("/payment/validate/:merchantTransactionId", async (req, res) => {
  const { code, merchantId, transactionId } = req.body;
  logger.info("Payment validation received:", {
    code,
    merchantId,
    transactionId,
  });
  try {
    const st =
      `/pg/v1/status/${merchantId}/${transactionId}` +
      process.env.VITE_SALT_KEY;
    const dataSha256 = sha256(st);
    const checksum = dataSha256 + "###" + process.env.VITE_SALT_INDEX;

    const options = {
      method: "GET",
      url: `${process.env.VITE_PHONE_PE_HOST_URL}/${merchantId}/${transactionId}`,
      headers: {
        accept: "application/json",
        "Content-Type": "application/json",
        "X-VERIFY": `${checksum}`,
        "X-MERCHANT-ID": `${merchantId}`,
      },
    };

    const response = await axios.request(options);
    if (response.data.code === "PAYMENT_SUCCESS") {
      logger.info("Payment successful:", response.data);
      res.status(200).send("Payment successful");
    } else {
      logger.warn("Payment failed:", response.data);
      res.status(400).send("Payment failed");
    }
  } catch (error) {
    logger.error("Error in /payment/validate/:", error);
    res
      .status(500)
      .json({ error: "An error occurred while validating the payment" });
  }
});

// Error handling middleware
app.use((err, req, res, next) => {
  logger.error(err.stack);
  res.status(500).send("Something broke!");
});

module.exports.handler = serverless(app);

// listen to port 3000
// app.listen(3000, () => {
//   console.log("Server is running on port 3000");
// });
