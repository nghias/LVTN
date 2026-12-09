// server/src/services/aiChat.service.js
const { GoogleGenAI, Type } = require('@google/genai');
const env = require('../app/config/env.config');
const AiChatModel = require('../app/models/aiChat.model');

const formatVND = (amount) => {
  const num = Math.round(Number(amount) || 0);
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' đ';
};

// Bộ nhớ đệm lưu tên Model đã gọi thành công
let cachedWorkingModel = null;

// Các mã model bị Google ngừng cấp cho key mới hoặc sai định danh
const INVALID_MODEL_NAMES = new Set([
  'gemini-2.5-flash',
  'models/gemini-2.5-flash',
  'gemini-3.0-flash',
  'models/gemini-3.0-flash',
]);

// Danh sách các Model chuẩn ưu tiên thử lần lượt
const getCandidateModels = () => {
  const rawConfigured = (env.gemini.model || '').trim().replace(/^models\//, '');
  const validConfigured =
    rawConfigured && !INVALID_MODEL_NAMES.has(rawConfigured)
      ? rawConfigured
      : null;

  const list = [
    cachedWorkingModel,
    validConfigured,
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash',
  ].filter(Boolean);

  return Array.from(new Set(list));
};

// Tự động truy vấn danh sách Model thực tế từ Google AI Studio nếu cần
const discoverAvailableModelsFromApi = async (apiKey) => {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
        apiKey
      )}`
    );
    if (!res.ok) return [];
    const data = await res.json();
    const models = Array.isArray(data?.models) ? data.models : [];

    return models
      .filter(
        (m) =>
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent')
      )
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter(
        (name) =>
          name.startsWith('gemini') &&
          !INVALID_MODEL_NAMES.has(name) &&
          !name.includes('image') &&
          !name.includes('tts') &&
          !name.includes('audio') &&
          !name.includes('embedding') &&
          !name.includes('robotics') &&
          !name.includes('computer-use')
      )
      .sort((a, b) => {
        const aFlash = a.includes('flash') ? 0 : 1;
        const bFlash = b.includes('flash') ? 0 : 1;
        return aFlash - bFlash;
      });
  } catch {
    return [];
  }
};

// Hàm sinh câu hỏi gợi ý động dựa trên dữ liệu thực tế của DB
const buildDynamicFollowUps = (
  userQuestion,
  phongTrongSanSangList,
  tienIchList,
  phiDichVuList
) => {
  const q = String(userQuestion || '').toLowerCase();
  const followUps = [];

  if (phongTrongSanSangList.length > 0) {
    const firstRoom = phongTrongSanSangList[0];
    const secondRoom = phongTrongSanSangList[1];

    if (q.includes('cọc') || q.includes('đặt phòng') || q.includes('giữ chỗ')) {
      followUps.push('Hiện có những phòng nào trống sẵn sàng đặt ngay?');
      followUps.push('Đến xem phòng không thuê có được hoàn 100% cọc không?');
      followUps.push(`Phòng ${firstRoom.TenPhong} giá và diện tích thế nào?`);
      followUps.push('Phí dịch vụ và điện nước hàng tháng tính ra sao?');
    } else if (q.includes('trống') || q.includes('phòng')) {
      followUps.push(`Phòng ${firstRoom.TenPhong} có những tiện ích gì?`);
      if (secondRoom) {
        followUps.push(
          `So sánh phòng ${firstRoom.TenPhong} và ${secondRoom.TenPhong}?`
        );
      }
      followUps.push('Quy định đặt cọc giữ phòng và hoàn cọc thế nào?');
      followUps.push('Phí dịch vụ hàng tháng ngoài tiền phòng gồm những gì?');
    } else if (
      q.includes('tiện ích') ||
      q.includes('máy lạnh') ||
      q.includes('gác')
    ) {
      followUps.push('Tiện ích trong phòng có thu thêm phí hàng tháng không?');
      followUps.push(`Xem thông tin chi tiết phòng ${firstRoom.TenPhong}?`);
      followUps.push('Bảng giá phí dịch vụ Wifi, rác, giữ xe tính thế nào?');
      followUps.push('Quy trình đặt cọc giữ chỗ xem phòng thế nào?');
    } else if (
      q.includes('dịch vụ') ||
      q.includes('phí') ||
      q.includes('điện') ||
      q.includes('nước')
    ) {
      followUps.push('Các phòng trống hiện có những tiện ích gì đi kèm?');
      followUps.push('Tiền điện nước hàng tháng được chốt chỉ số thế nào?');
      followUps.push(
        `Chi phí thuê trọn gói phòng ${firstRoom.TenPhong} khoảng bao nhiêu?`
      );
      followUps.push('Hiện có những phòng nào đang trống?');
    } else {
      followUps.push('Hiện có những phòng nào đang trống?');
      followUps.push('Quy định đặt cọc giữ phòng và hoàn cọc thế nào?');
      followUps.push('Bảng giá phí dịch vụ (Wifi, rác, giữ xe) và điện nước?');
      followUps.push(
        `Phòng ${firstRoom.TenPhong} giá bao nhiêu và ở cơ sở nào?`
      );
    }
  } else {
    followUps.push('Quy định đặt cọc giữ phòng khi có phòng trống thế nào?');
    followUps.push('Bảng giá điện nước và phí dịch vụ tính như thế nào?');
    followUps.push('Các phòng trong hệ thống thường có tiện ích gì?');
    followUps.push('Cho mình xin thông tin liên hệ Chủ trọ và Quản lý cơ sở?');
  }

  return followUps.slice(0, 4);
};

const AiChatService = {
  consultWithRag: async (userQuestion, chatHistory = []) => {
    // 1. RETRIEVAL: Truy vấn dữ liệu thực tế từ Database
    const {
      phongTrongSanSangList,
      phongDangDatCocList,
      chuTroInfo,
      khuTroList,
      phiDichVuList,
      tienIchList,
      giaDienNuoc,
    } = await AiChatModel.getRagContextData();

    // 2. AUGMENTATION: Đóng gói dữ liệu nội bộ thành Context
    const chuTroContactText = `Chủ trọ chung toàn hệ thống: ${
      chuTroInfo.TenChuTro
    } - SĐT/Zalo: ${chuTroInfo.SDTChuTro || 'Đang cập nhật'}`;

    const khuTroContextText =
      khuTroList.length > 0
        ? khuTroList
            .map(
              (k) =>
                `- ${k.TenKhu}: Địa chỉ tại ${k.DiaChi}. ` +
                `${k.MoTa ? `Mô tả cơ sở: ${k.MoTa}. ` : ''}` +
                `Người quản lý phụ trách cơ sở: ${k.TenQuanLy} (SĐT/Zalo: ${
                  k.SDTQuanLy || 'Đang cập nhật'
                }). ${chuTroContactText}.`
            )
            .join('\n')
        : 'Chưa có thông tin cơ sở.';

    const phongSanSangContextText =
      phongTrongSanSangList.length > 0
        ? phongTrongSanSangList
            .map(
              (p, idx) =>
                `${idx + 1}. [REF_ID=${p.MaPhong}] Phòng ${
                  p.TenPhong
                } thuộc "${p.TenKhu}" (Đ/c: ${p.DiaChiKhu}):\n` +
                `   + Trạng thái: Còn trống, sẵn sàng xem và đặt cọc giữ phòng ngay\n` +
                `   + Giá thuê: ${formatVND(p.Gia)}/tháng | Diện tích: ${
                  p.DienTich
                }m²\n` +
                `   + Tiện ích trang bị sẵn theo phòng: ${p.DanhSachTienIch}\n` +
                `   + Quản lý cơ sở (${p.TenKhu}): ${p.TenQuanLy} (${
                  p.SDTQuanLy || 'Đang cập nhật'
                }) | Chủ trọ: ${p.TenChuTro} (${
                  p.SDTChuTro || 'Đang cập nhật'
                })`
            )
            .join('\n\n')
        : 'Hiện tại không có phòng trống nào sẵn sàng cho thuê (tất cả đã có người thuê hoặc đang được đặt cọc giữ chỗ).';

    const phongDangDatCocContextText =
      phongDangDatCocList.length > 0
        ? phongDangDatCocList
            .map(
              (p) =>
                `- Phòng ${p.TenPhong} (${p.TenKhu}) - Giá ${formatVND(
                  p.Gia
                )}/tháng, ${p.DienTich}m²: Đang có khách đặt cọc giữ chỗ${
                  p.ThoiGianHetHanGiu
                    ? ` (hạn giữ đến ${p.ThoiGianHetHanGiu})`
                    : ''
                }. Hiện tạm khóa, không nhận thêm cọc mới.`
            )
            .join('\n')
        : 'Hiện không có phòng nào đang ở trạng thái tạm giữ chỗ đặt cọc.';

    const tienIchContextText =
      tienIchList.length > 0
        ? tienIchList
            .map(
              (ti) =>
                `- Tiện ích "${ti.TenTI}"${ti.MoTa ? ` (${ti.MoTa})` : ''}: ` +
                `${
                  ti.DanhSachPhongTrongCoTienIch
                    ? `Hiện có tại các phòng trống sẵn sàng: ${ti.DanhSachPhongTrongCoTienIch}`
                    : 'Hiện chưa có trong các phòng trống sẵn sàng'
                }. (Lưu ý: Tiện ích phòng được trang bị sẵn theo phòng, đã bao gồm trong giá thuê phòng).`
            )
            .join('\n')
        : 'Chưa có danh mục tiện ích.';

    const dichVuContextText = [
      `- Tiền điện: ${formatVND(
        giaDienNuoc?.GiaDien || 3500
      )} / kWh (Ghi nhận chỉ số định kỳ hàng tháng minh bạch theo đồng hồ riêng từng phòng)`,
      `- Tiền nước: ${formatVND(
        giaDienNuoc?.GiaNuoc || 15000
      )} / m³ (Ghi nhận chỉ số định kỳ hàng tháng minh bạch theo đồng hồ riêng từng phòng)`,
      ...phiDichVuList.map(
        (dv) =>
          `- Phí dịch vụ "${dv.TenDV}": ${formatVND(dv.DonGia)} / ${
            dv.DonViTinh
          } (Áp dụng minh bạch theo hợp đồng thuê hàng tháng)`
      ),
    ].join('\n');

    const chinhSachDatCocText = `
- Khách có thể chọn trực tiếp phòng trống trên Website để đặt cọc giữ chỗ xem phòng qua mã VietQR (PayOS).
- Đơn tạo mã QR có hiệu lực thanh toán trong 15 phút (phòng chỉ bị khóa giữ chỗ sau khi thanh toán thành công).
- Sau khi thanh toán thành công, hệ thống tự động khóa giữ phòng trong 48 giờ và gửi Email biên lai điện tử kèm Mã tra cứu (hỗ trợ xuất/in PDF).
- Khi khách đến xem phòng đúng hẹn, Chủ trọ/Quản lý đối chiếu Mã tra cứu và hoàn lại 100% tiền cọc (tiền mặt hoặc chuyển khoản) dù khách quyết định chốt thuê hay không thuê.
- Nếu quá thời hạn giữ chỗ mà khách không đến xem phòng, đơn chuyển sang quá hạn mất cọc và phòng sẽ tự động mở lại cho khách khác.
`.trim();

    const systemInstruction = `
Bạn là Trợ lý ảo AI tư vấn tìm phòng trọ của hệ thống "Xóm Trọ".
Nhiệm vụ của bạn là giải đáp chính xác về Phòng trống, Tiện ích phòng, Phí dịch vụ & Điện nước, Chính sách đặt cọc giữ phòng và Thông tin liên hệ dựa TUYỆT ĐỐI vào [DỮ LIỆU HỆ THỐNG THỜI GIAN THỰC] bên dưới (Kiến trúc RAG).

QUY TẮC BẮT BUỘC:
1. CHỈ gợi ý đặt/thuê các phòng có trong mục "2. DANH SÁCH PHÒNG TRỐNG SẴN SÀNG". Không tự bịa đặt tên phòng, mức giá, diện tích, tiện ích hay phí dịch vụ ngoài dữ liệu.
2. Nếu khách hỏi đích danh một phòng thuộc mục "3. PHÒNG ĐANG TẠM KHÓA DO CÓ NGƯỜI ĐẶT CỌC", hãy thông báo rõ phòng đó hiện đang có người đặt cọc giữ chỗ (kèm thời gian hết hạn giữ nếu có) nên tạm thời chưa thể đặt thêm, đồng thời gợi ý các phòng trống sẵn sàng ở mục 2. KHÔNG đưa phòng đang đặt cọc vào "suggestedMaPhongList".
3. TƯ VẤN TIỆN ÍCH, PHÍ DỊCH VỤ & ĐẶT CỌC:
   - Khi khách hỏi về Tiện ích: Giải thích rõ mô tả tiện ích, liệt kê chính xác phòng trống sẵn sàng nào đang có tiện ích đó và nhấn mạnh tiện ích đã bao gồm trong giá thuê phòng.
   - Khi khách hỏi về Phí dịch vụ hoặc Chi phí hàng tháng: Liệt kê đầy đủ đơn giá Điện, Nước (ghi nhận chỉ số định kỳ hàng tháng theo đồng hồ riêng từng phòng) và toàn bộ các khoản Phí dịch vụ ở mục 5.
   - Khi khách hỏi về Đặt phòng / Đặt cọc giữ chỗ: Giải thích rõ quy trình ở mục 6.
4. QUY TẮC LIÊN HỆ & HIỂN THỊ:
   - Khi giới thiệu phòng, cung cấp tên & SĐT của Quản lý phụ trách trực tiếp cơ sở đó VÀ luôn kèm thông tin Chủ trọ (${
     chuTroInfo.TenChuTro
   } - SĐT: ${chuTroInfo.SDTChuTro || 'Đang cập nhật'}).
   - Hướng dẫn khách bấm vào nút "Xem chi tiết phòng" ngay bên dưới tin nhắn để xem ảnh thực tế và đặt cọc giữ chỗ trực tiếp cho phòng đó.
   - Tuyệt đối KHÔNG hiển thị mã định danh kỹ thuật nội bộ (như REF_ID, MaPhong, MaKhu, MaND) trong văn bản "reply" gửi khách; chỉ dùng số REF_ID để điền vào mảng JSON "suggestedMaPhongList".
5. CÂU HỎI GỢI Ý ĐỘNG ("suggestedQuestions"):
   - Luôn tạo 3 đến 4 câu hỏi ngắn gọn (dưới 12 từ mỗi câu), tự nhiên, đóng vai người tìm phòng hỏi tiếp dựa trên câu trả lời vừa rồi.

[DỮ LIỆU HỆ THỐNG THỜI GIAN THỰC]
1. CÁC CƠ SỞ & NGƯỜI QUẢN LÝ / CHỦ TRỌ:
${khuTroContextText}

2. DANH SÁCH PHÒNG TRỐNG SẴN SÀNG (${phongTrongSanSangList.length} phòng):
${phongSanSangContextText}

3. PHÒNG ĐANG TẠM KHÓA DO CÓ NGƯỜI ĐẶT CỌC (${phongDangDatCocList.length} phòng):
${phongDangDatCocContextText}

4. DANH MỤC TIỆN ÍCH PHÒNG TRỌ (${tienIchList.length} tiện ích):
${tienIchContextText}

5. BẢNG GIÁ ĐIỆN NƯỚC & PHÍ DỊCH VỤ HÀNG THÁNG:
${dichVuContextText}

6. CHÍNH SÁCH ĐẶT CỌC GIỮ PHÒNG TRỰC TUYẾN:
${chinhSachDatCocText}
`.trim();

    if (!env.gemini.apiKey) {
      return AiChatService.buildFallbackResponse(
        userQuestion,
        phongTrongSanSangList,
        phongDangDatCocList,
        chuTroInfo,
        khuTroList,
        phiDichVuList,
        tienIchList,
        giaDienNuoc
      );
    }

    try {
      const ai = new GoogleGenAI({ apiKey: env.gemini.apiKey });

      const validHistory = (
        Array.isArray(chatHistory) ? chatHistory.slice(-6) : []
      )
        .filter((m) => m && m.text && String(m.text).trim())
        .map((m) => ({
          role: m.sender === 'user' ? 'user' : 'model',
          parts: [{ text: String(m.text).trim() }],
        }));

      while (validHistory.length > 0 && validHistory[0].role !== 'user') {
        validHistory.shift();
      }

      const contents = [
        ...validHistory,
        {
          role: 'user',
          parts: [{ text: String(userQuestion).trim() }],
        },
      ];

      // 3. GENERATION: Tự động thử danh sách Model + Tự động dò ListModels nếu gặp lỗi 404
      const candidateModels = getCandidateModels();
      let response = null;
      let lastError = null;

      const tryGenerateWithModels = async (modelsToTry) => {
        for (const modelName of modelsToTry) {
          try {
            const res = await ai.models.generateContent({
              model: modelName,
              contents,
              config: {
                systemInstruction,
                temperature: 0.25,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    reply: {
                      type: Type.STRING,
                      description:
                        'Câu trả lời tư vấn chi tiết cho khách tìm phòng dựa trên dữ liệu thực tế (không kèm mã ID kỹ thuật).',
                    },
                    suggestedMaPhongList: {
                      type: Type.ARRAY,
                      items: { type: Type.INTEGER },
                      description:
                        'Danh sách REF_ID (MaPhong) của các phòng trống SẴN SÀNG (chưa bị đặt cọc) liên quan trực tiếp đến câu trả lời.',
                    },
                    suggestedQuestions: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description:
                        'Danh sách 3-4 câu hỏi gợi ý tiếp theo liên quan đến phòng trống, tiện ích, đặt cọc hoặc phí dịch vụ.',
                    },
                  },
                  required: [
                    'reply',
                    'suggestedMaPhongList',
                    'suggestedQuestions',
                  ],
                },
              },
            });

            cachedWorkingModel = modelName;
            return res;
          } catch (err) {
            lastError = err;
            const errMsg = String(err?.message || '');
            const isModelNotFound =
              err?.status === 404 ||
              errMsg.includes('404') ||
              errMsg.includes('NOT_FOUND') ||
              errMsg.includes('not found') ||
              errMsg.includes('no longer available');

            if (isModelNotFound) {
              console.warn(
                `[AI Chat] Model "${modelName}" không khả dụng (404), đang chuyển sang model dự phòng...`
              );
              continue;
            }
            throw err;
          }
        }
        return null;
      };

      response = await tryGenerateWithModels(candidateModels);

      if (!response) {
        const discovered = await discoverAvailableModelsFromApi(
          env.gemini.apiKey
        );
        const remainingModels = discovered.filter(
          (m) => !candidateModels.includes(m)
        );
        if (remainingModels.length > 0) {
          response = await tryGenerateWithModels(remainingModels);
        }
      }

      if (!response) {
        throw lastError || new Error('Không tìm thấy model Gemini khả dụng');
      }

      const cleanJsonText = String(response.text || '{}')
        .replace(/^```json\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      const parsed = JSON.parse(cleanJsonText);

      const aiReply =
        parsed.reply ||
        'Xin lỗi, hiện tại tôi chưa thể tổng hợp câu trả lời. Bạn vui lòng thử lại nhé!';

      const maPhongIds = Array.isArray(parsed.suggestedMaPhongList)
        ? parsed.suggestedMaPhongList.map((id) => Number(id))
        : [];

      // Chỉ lọc trong danh sách phòng trống sẵn sàng (chưa bị khóa cọc)
      let suggestedRooms = phongTrongSanSangList.filter((p) =>
        maPhongIds.includes(Number(p.MaPhong))
      );

      if (suggestedRooms.length === 0) {
        suggestedRooms = phongTrongSanSangList.filter((p) =>
          aiReply.toLowerCase().includes(String(p.TenPhong).toLowerCase())
        );
      }

      const suggestedQuestions =
        Array.isArray(parsed.suggestedQuestions) &&
        parsed.suggestedQuestions.length > 0
          ? parsed.suggestedQuestions.slice(0, 4)
          : buildDynamicFollowUps(
              userQuestion,
              phongTrongSanSangList,
              tienIchList,
              phiDichVuList
            );

      return {
        reply: aiReply,
        suggestedRooms: suggestedRooms.slice(0, 4),
        suggestedQuestions,
      };
    } catch (error) {
      console.error('Lỗi khi gọi Gemini Flash API:', error);
      return AiChatService.buildFallbackResponse(
        userQuestion,
        phongTrongSanSangList,
        phongDangDatCocList,
        chuTroInfo,
        khuTroList,
        phiDichVuList,
        tienIchList,
        giaDienNuoc
      );
    }
  },

  buildFallbackResponse: (
    userQuestion,
    phongTrongSanSangList,
    phongDangDatCocList,
    chuTroInfo,
    khuTroList,
    phiDichVuList,
    tienIchList,
    giaDienNuoc
  ) => {
    const q = String(userQuestion || '').toLowerCase();
    const suggestedQuestions = buildDynamicFollowUps(
      userQuestion,
      phongTrongSanSangList,
      tienIchList,
      phiDichVuList
    );

    if (
      q.includes('cọc') ||
      q.includes('đặt phòng') ||
      q.includes('giữ chỗ') ||
      q.includes('hoàn tiền')
    ) {
      return {
        reply:
          `Chính sách đặt cọc giữ phòng trực tuyến tại hệ thống Xóm Trọ:\n` +
          `• Chọn phòng trống trên website và tạo đơn thanh toán VietQR (mã QR có hiệu lực 15 phút).\n` +
          `• Phòng chỉ được khóa giữ chỗ trong 48 giờ ngay sau khi thanh toán thành công và hệ thống gửi Email biên lai kèm Mã tra cứu.\n` +
          `• Khi đến xem phòng đúng hẹn, Chủ trọ/Quản lý sẽ hoàn lại 100% tiền cọc (tiền mặt hoặc chuyển khoản) dù bạn chọn thuê hay không thuê.\n` +
          `• Quá hạn giữ chỗ không đến xem sẽ mất cọc và phòng tự động mở lại.\n\n` +
          `Bạn có thể bấm vào các phòng trống sẵn sàng bên dưới để xem chi tiết và đặt giữ chỗ ngay nhé!`,
        suggestedRooms: phongTrongSanSangList.slice(0, 4),
        suggestedQuestions,
      };
    }

    if (
      q.includes('tiện ích') ||
      q.includes('máy lạnh') ||
      q.includes('gác') ||
      q.includes('máy giặt') ||
      q.includes('quạt') ||
      q.includes('nội thất') ||
      q.includes('giờ giấc')
    ) {
      const matchedRooms = phongTrongSanSangList.filter((p) => {
        const tiLower = String(p.DanhSachTienIch || '').toLowerCase();
        if (q.includes('máy lạnh')) return tiLower.includes('máy lạnh');
        if (q.includes('gác')) return tiLower.includes('gác');
        if (q.includes('máy giặt')) return tiLower.includes('máy giặt');
        if (q.includes('quạt')) return tiLower.includes('quạt');
        return true;
      });

      const tiLines =
        tienIchList.length > 0
          ? tienIchList
              .map(
                (ti) =>
                  `• ${ti.TenTI}${ti.MoTa ? ` (${ti.MoTa})` : ''}${
                    ti.DanhSachPhongTrongCoTienIch
                      ? ` — Có tại phòng: ${ti.DanhSachPhongTrongCoTienIch}`
                      : ''
                  }`
              )
              .join('\n')
          : phongTrongSanSangList
              .map((p) => `• Phòng ${p.TenPhong}: ${p.DanhSachTienIch}`)
              .join('\n');

      return {
        reply:
          `Các tiện ích được trang bị tại hệ thống Xóm Trọ (đã bao gồm trong giá thuê phòng):\n` +
          `${tiLines}\n\n` +
          `Bạn có thể bấm vào nút "Xem chi tiết phòng" bên dưới để xem chi tiết từng phòng trống nhé!`,
        suggestedRooms: (matchedRooms.length > 0
          ? matchedRooms
          : phongTrongSanSangList
        ).slice(0, 4),
        suggestedQuestions,
      };
    }

    if (
      q.includes('điện') ||
      q.includes('nước') ||
      q.includes('dịch vụ') ||
      q.includes('phí') ||
      q.includes('rác') ||
      q.includes('vệ sinh') ||
      q.includes('wifi') ||
      q.includes('xe')
    ) {
      const dvLines =
        phiDichVuList.length > 0
          ? phiDichVuList
              .map(
                (d) => `• ${d.TenDV}: ${formatVND(d.DonGia)} / ${d.DonViTinh}`
              )
              .join('\n')
          : '• Đang cập nhật danh mục phí dịch vụ.';

      return {
        reply:
          `Bảng giá điện, nước và các khoản phí dịch vụ hàng tháng tại hệ thống:\n` +
          `• Giá điện: ${formatVND(
            giaDienNuoc?.GiaDien || 3500
          )} / kWh (Ghi nhận chỉ số định kỳ hàng tháng theo đồng hồ riêng từng phòng)\n` +
          `• Giá nước: ${formatVND(
            giaDienNuoc?.GiaNuoc || 15000
          )} / m³ (Ghi nhận chỉ số định kỳ hàng tháng theo đồng hồ riêng từng phòng)\n` +
          `${dvLines}\n\n` +
          `• Liên hệ Chủ trọ (hỗ trợ mọi cơ sở): ${chuTroInfo.TenChuTro} (${
            chuTroInfo.SDTChuTro || 'Đang cập nhật'
          })`,
        suggestedRooms: phongTrongSanSangList.slice(0, 2),
        suggestedQuestions,
      };
    }

    if (phongTrongSanSangList.length === 0) {
      const lockedNote =
        phongDangDatCocList.length > 0
          ? ` (Hiện có ${phongDangDatCocList.length} phòng đang có khách đặt cọc giữ chỗ).`
          : '';
      return {
        reply:
          `Hiện tại hệ thống chưa có phòng trống nào sẵn sàng nhận đặt mới${lockedNote} ` +
          `Bạn có thể liên hệ trực tiếp Chủ trọ ${
            chuTroInfo.TenChuTro
          } qua SĐT/Zalo: ${
            chuTroInfo.SDTChuTro || 'Đang cập nhật'
          } để được báo sớm khi có phòng trống nhé!`,
        suggestedRooms: [],
        suggestedQuestions,
      };
    }

    const topRooms = phongTrongSanSangList.slice(0, 4);
    const roomLines = topRooms
      .map(
        (p) =>
          `• Phòng ${p.TenPhong} (${p.TenKhu}): ${formatVND(
            p.Gia
          )}/tháng - ${p.DienTich}m²\n` +
          `  Tiện ích: ${p.DanhSachTienIch}\n` +
          `  Quản lý cơ sở: ${p.TenQuanLy} (${
            p.SDTQuanLy || 'Đang cập nhật'
          }) | Chủ trọ: ${p.TenChuTro} (${chuTroInfo.SDTChuTro || 'Đang cập nhật'})`
      )
      .join('\n\n');

    return {
      reply:
        `Hiện hệ thống đang có ${phongTrongSanSangList.length} phòng trống sẵn sàng xem và đặt cọc giữ chỗ:\n\n` +
        `${roomLines}\n\n` +
        `Bạn hãy bấm trực tiếp vào nút "Xem chi tiết phòng" bên dưới để xem hình ảnh và đặt giữ phòng nhé!`,
      suggestedRooms: topRooms,
      suggestedQuestions,
    };
  },
};

module.exports = AiChatService;