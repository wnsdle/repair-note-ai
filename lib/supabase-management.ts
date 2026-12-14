import { createClient } from "@supabase/supabase-js";

/**
 * 정비소 관리 웹(정비웹)의 Supabase를 "읽기 전용"으로 연결합니다.
 *
 * 이 파일에는 Supabase 주소나 키를 적지 않습니다. Vercel 환경변수에서 읽습니다.
 * 테이블을 직접 조회하지 않고, 정비웹 DB에 정의된 통합 조회 함수(RPC)만 호출합니다.
 * (정비웹 DB의 테이블은 로그인한 사용자만 읽을 수 있도록 잠겨 있습니다.)
 */
export function getManagementSupabase() {
  const url = process.env.MANAGEMENT_SUPABASE_URL;
  const key = process.env.MANAGEMENT_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      "정비웹 연동 환경변수(MANAGEMENT_SUPABASE_URL, MANAGEMENT_SUPABASE_ANON_KEY)가 없습니다."
    );
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export type ManagementOrder = {
  orderId: string;
  plateNumber: string;
  vehicleType: string;
  mileage: number | null;
  repairDate: string;
};

/**
 * 오더번호로 정비웹 접수 정보를 조회합니다.
 *
 * 정비웹 DB의 `integration_lookup_order` 함수가 공유 토큰(MANAGEMENT_LOOKUP_TOKEN)을
 * 확인한 뒤 차량번호·차종·주행거리·정비일만 돌려줍니다. 정비노트 AI는 이 네 값만 씁니다.
 */
export async function lookupManagementOrder(orderId: string): Promise<ManagementOrder | null> {
  const token = process.env.MANAGEMENT_LOOKUP_TOKEN;
  if (!token) {
    throw new Error("정비웹 연동 환경변수(MANAGEMENT_LOOKUP_TOKEN)가 없습니다.");
  }

  const supabase = getManagementSupabase();
  const { data, error } = await supabase.rpc("integration_lookup_order", {
    p_order_id: orderId,
    p_token: token,
  });

  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;

  return {
    orderId: String(row.order_id ?? orderId),
    plateNumber: String(row.plate_number ?? ""),
    vehicleType: String(row.vehicle_type ?? ""),
    mileage: row.mileage === null || row.mileage === undefined ? null : Number(row.mileage),
    repairDate: String(row.repair_date ?? ""),
  };
}
