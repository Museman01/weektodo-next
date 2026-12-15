#![cfg_attr(target_arch = "wasm32", no_std)]

#[cfg(target_arch = "wasm32")]
#[panic_handler]
fn panic(_: &core::panic::PanicInfo<'_>) -> ! {
    core::arch::wasm32::unreachable()
}

const CELLS: usize = 42;
static mut GRID: [i32; CELLS] = [0; CELLS];

fn leap(year: i32) -> bool {
    year % 4 == 0 && (year % 100 != 0 || year % 400 == 0)
}

fn month_len(year: i32, month: usize) -> i32 {
    const LENGTHS: [i32; 12] = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    LENGTHS[month] + i32::from(month == 1 && leap(year))
}

fn month_grid(year: i32, month: i32, week_start: i32) -> Option<[i32; CELLS]> {
    if !(1901..=2099).contains(&year) || !(0..12).contains(&month) || !(0..7).contains(&week_start) {
        return None;
    }
    // In the proleptic Gregorian calendar, 0001-01-01 was a Monday.
    let y = year - 1;
    let before_year = y * 365 + y / 4 - y / 100 + y / 400;
    let before_month: i32 = (0..month as usize).map(|m| month_len(year, m)).sum();
    let lead = (before_year + before_month + 1 - week_start).rem_euclid(7);
    let len = month_len(year, month as usize);
    let prev_month = (month + 11) % 12;
    let prev_year = year - i32::from(month == 0);
    let prev_len = month_len(prev_year, prev_month as usize);
    let mut result = [0; CELLS];
    for (i, cell) in result.iter_mut().enumerate() {
        let day = i as i32 + 1 - lead;
        let (y, m, d) = if day < 1 {
            (prev_year, prev_month, day + prev_len)
        } else if day > len {
            (year + i32::from(month == 11), (month + 1) % 12, day - len)
        } else {
            (year, month, day)
        };
        *cell = y * 10_000 + (m + 1) * 100 + d;
    }
    Some(result)
}

#[no_mangle]
pub extern "C" fn calendar_grid(year: i32, month: i32, week_start: i32) -> *const i32 {
    let Some(result) = month_grid(year, month, week_start) else {
        return core::ptr::null();
    };
    // JS copies the output synchronously; the WebAssembly memory is not shared.
    let ptr = core::ptr::addr_of_mut!(GRID);
    unsafe { ptr.write(result) };
    ptr.cast()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn leap_day_and_week_start() {
        let monday = month_grid(2024, 1, 1).unwrap();
        let sunday = month_grid(2024, 1, 0).unwrap();
        assert_eq!(monday[0], 20240129);
        assert_eq!(sunday[0], 20240128);
        assert!(monday.contains(&20240229));
        assert!(!month_grid(2023, 1, 1).unwrap().contains(&20230229));
    }

    #[test]
    fn includes_neighbouring_years_and_rejects_out_of_range() {
        let grid = month_grid(2026, 11, 1).unwrap();
        assert_eq!(grid[0], 20261130);
        assert_eq!(grid[41], 20270110);
        assert!(month_grid(1800, 0, 0).is_none());
        assert!(month_grid(2026, 12, 0).is_none());
        assert!(month_grid(2026, 0, -1).is_none());
    }
}
