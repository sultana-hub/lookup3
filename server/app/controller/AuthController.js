const { hashedPassword, comparePassword } = require("../middleware/Authcheck")
const Usermodel = require("../model/usermodel")
const jwt = require('jsonwebtoken')
const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');
const crypto = require('crypto')
const axios = require('axios');
const transporter = require("../config/EmailConfig")
const dotenv = require('dotenv')
const htmlTable=require('../helper/htmlTable')
// API URL
const apiUrl = 'http://localhost:3000/api/productlist';

const generateotp = () => crypto.randomInt(100000, 999999).toString()
class AuthController {
    async register(req, res) {
        try {
            const { name, email, phone, password } = req.body
            const existinguser = await Usermodel.findOne({ email })
            if (existinguser) {
                return res.status(409).json({
                    status: false,
                    message: "Email is already registered",
                });
            }
            const hash = hashedPassword(password)
            const otp = generateotp()
            const otpExpiry = new Date(Date.now() + 10 * 60 * 1000)
            console.log(otpExpiry.toString());
            const udata = new Usermodel({
                name,
                email,
                phone,
                password: hash,
                otp,
                otpExpiry,
            });
            if (req.file) {
                udata.image = req.file.path
            }
            const data = await udata.save()
            console.log(data);

            await transporter.sendMail({
                from: process.env.EMAIL_FROM || 'doramypet4@gmail.com',
                to: email,
                subject: 'OTP Verification',

                text: `Your OTP is: ${otp}`,
                html: `<p>Dear ${data.name},</p><p>Thank you for signing up with our website. To complete your registration, please verify your email address by entering the following one-time password (OTP)</p>
                       <h2>OTP: ${otp}</h2>
                       <p>This OTP is valid for 10 minutes. If you didn't request this OTP, please ignore this email.</p>`
            })
            return res.status(201).json({
                status: true,
                message: 'User registation Successfully',
                data: data
            })
        } catch (error) {
            return res.status(400).json({
                status: false,
                message: error.message
            })
        }
    }
    async verifyotp(req, res) {
        try {
            const { email, otp } = req.body;

            if (!email || !otp) {
                return res.status(400).json({ message: 'Email and OTP are required' });
            }

            const user = await Usermodel.findOne({ email });

            if (!user) {
                return res.status(400).json({ message: 'User not found' });
            }

            if (user.isVerified) {
                return res.status(400).json({ message: 'User already verified' });
            }

            if (String(user.otp) !== String(otp)) {
                return res.status(400).json({ message: 'Invalid OTP' });
            }

            if (user.otpExpiry < new Date()) {
                return res.status(400).json({ message: 'OTP has expired' });
            }

            user.isVerified = true;
            user.otp = undefined;
            user.otpExpiry = undefined;

            await user.save();

            return res.status(200).json({ message: 'User verified successfully' });

        } catch (error) {
            console.error('Verify OTP error:', error.message);
            return res.status(500).json({ message: 'Internal server error' });
        }
    }



    async resendotp(req, res) {
        try {
            const { email } = req.body
            const user = await Usermodel.findOne({ email })
            if (!user)
                return res.status(400).json({
                    message: 'User not found'
                })
            if (user.isVerified)
                return res.status(400).json({
                    message: 'User already verified'
                })

            const otp = generateotp()
            user.otp = otp
            user.otpExpiry = new Date(Date.now() + 10 * 60 * 1000)
            console.log("Expires at:", user.otpExpiry.toString());
            await user.save()
            await transporter.sendMail({
                from: process.env.EMAIL_FROM || 'doramypet4@gmail.com',
                to: email,
                subject: 'Resend OTP Verification',
                text: `Your new OTP is: ${otp}`,
                html: `<p>Dear ${user.name},</p><p>Thank you for signing up with our website. To complete your registration, please verify your email address by entering the following one-time password (OTP)</p>
                       <h2>OTP: ${otp}</h2>
                       <p>This OTP is valid for 10 minutes. If you didn't request this OTP, please ignore this email.</p>`

            })
            return res.status(200).json({
                message: 'OTP resent successfully.'
            })
        } catch (error) {
            return res.status(500).json({
                status: false,
                message: error.message,
            });
        }

    }
    async login(req, res) {
        try {
            const { email, password } = req.body
            const user = await Usermodel.findOne({ email })
            if (!user) {
                return res.status(400).json({
                    status: false,
                    message: 'user not found'
                })
            }
            const ismatch = comparePassword(password, user.password)
            if (!ismatch) {
                return res.status(400).json({
                    status: false,
                    message: 'invalid password'
                })
            }
            const token = jwt.sign({
                _id: user._id,
                name: user.name,
                email: user.email,
                profile: user.image
            }, process.env.JWT_SECRECT_KEY, { expiresIn: '2h' })
            return res.status(200).json({
                status: true,
                message: 'login successfully',
                user: {
                    _id: user._id,
                    name: user.name,
                    email: user.email,
                    profile: user.image
                },
                token: token
            })
        } catch (error) {
            res.status(400).json({
                status: false,
                message: error.message
            })
        }
    }
    async profile(req, res) {
        try {
            return res.status(200).json({
                status: true,
                message: "Welcome to user profile",
                data: req.user
            })
        } catch (error) {
            return res.status(400).json({
                status: false,
                message: error.message
            })
        }
    }
    async editprofile(req, res) {
        try {
            const id = req.params.id
            const editdata = await Usermodel.findById(id)
            return res.status(200).json({
                status: true,
                message: "Single profile fetched",
                data: editdata
            })
        } catch (error) {
            return res.status(400).json({
                status: false,
                message: error.message
            })
        }
    }
    async updateprofile(req, res) {
        try {
            const id = req.params.id

            const existingprofile = await Usermodel.findById(id);
            if (!existingprofile) {
                return res.status(404).json({
                    status: false,
                    message: "user not found",
                });
            }

            let updateData = { ...req.body };


            if (req.file) {
                if (existingprofile.image) {
                    const oldImagePath = path.join(__dirname, '..', '..', existingprofile.image);
                    console.log();

                    fs.unlink(oldImagePath, (err) => {
                        if (err) console.error("Error deleting old image:", err);
                    });
                }
                updateData.image = req.file.path;
            }

            // DEBUG: Log what we are updating
            console.log("Update data:", updateData);

            // Update the user
            const updatedprofile = await Usermodel.findByIdAndUpdate(id, updateData, {
                new: true,
                runValidators: true,
            });



            if (!updatedprofile) {
                return res.status(404).json({
                    status: false,
                    message: "user not found",
                });
            }
            return res.status(200).json({
                status: true,
                message: " profile updated Successfully",
                data: updatedprofile
            })
        } catch (error) {
            return res.status(400).json({
                status: false,
                message: error.message
            })
        }
    }
    async deleteprofile(req, res) {
        console.log(req.body);

        try {
            const id = req.params.id

            const updatedata = await Usermodel.findByIdAndDelete(id)
            if (!updatedata) {
                return res.status(404).json({
                    status: false,
                    message: "banner not found",
                });
            }

            if (updatedata.image) {

                const absolutePath = path.join(__dirname, '..', '..', updatedata.image);
                console.log("__dirname to delete:", __dirname);
                console.log("Attempting to delete:", absolutePath);

                if (fsSync.existsSync(absolutePath)) {
                    await fs.unlink(absolutePath);
                    console.log(absolutePath);

                    console.log("File deleted:", absolutePath);
                } else {
                    console.log("File not found:", absolutePath);
                }
            }

            return res.status(200).json({
                status: true,
                message: " profile deleted Successfully",

            })


        } catch (error) {
            console.log(error);
            console.error('Error deleting file:', err);
        }

    }

    // Fetch product list and send email
    async sendProductListEmail(req, res) {
        try {
            // Step 1: Fetch from API
            const { email } = req.body;

            if (!email) {
                return res.status(400).json({ message: 'Email  are required' });
            }

            const user = await Usermodel.findOne({ email });

            if (!user) {
                return res.status(400).json({ message: 'User not found' });
            }

            const response = await axios.get(apiUrl);
            const productList = response.data.data;
            console.log(productList);

            // Step 2: Create transporter
            const transporter = nodemailer.createTransport({
                service: 'gmail',
                auth: {
                    user: process.env.my_email,
                    pass: process.env.my_password
                }
            });

            // Step 3: Send email
            const mailOptions = {
                from: 'shreelekhasaha2000@gmail.com',
                to: email,
                subject: 'Product List',
                html: `<h3>Here is the latest product list:</h3>${htmlTable(productList)}`
            };

            await transporter.sendMail(mailOptions);
            console.log('Email sent successfully.');
            return res.status(200).json({
                status: true,
                message: "Email sent successfully."
            })
        } catch (error) {
            console.error('Error:', error.message);
            return res.status(500).json({
                status: false,
                message: error.message
            })
        }
    }



}
module.exports = new AuthController()